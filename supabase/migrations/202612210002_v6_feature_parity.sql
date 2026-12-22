-- Reading Cat v7.3: v6 feature parity in the member app.
-- Apply after 202612210001. Safe to re-run.
--
-- 1. bank_questions gains multiple-choice options, explanations and the v6 category (v/g/e/l).
-- 2. The owner's copied 599-question bank is backfilled from public.questions, which still holds
--    the v6 options/explanations that the first copy left out.
-- 3. Answers recorded on the v6 page (legacy_pwa_events) are copied into member_attempts so the
--    v7 review schedule and statistics see the full history. Re-run this file to copy newer ones.
-- 4. member_api returns the new fields and accepts options/explanation in put_questions.

alter table public.bank_questions
  add column if not exists options jsonb not null default '[]'::jsonb,
  add column if not exists explanation text,
  add column if not exists category text;
alter table public.bank_questions drop constraint if exists bank_questions_options_array;
alter table public.bank_questions add constraint bank_questions_options_array check (jsonb_typeof(options) = 'array');
alter table public.bank_questions drop constraint if exists bank_questions_category_check;
alter table public.bank_questions add constraint bank_questions_category_check check (category is null or category in ('v','g','e','l'));

-- Same option rule as legacy_sync: up to three non-blank distractors that differ from the answer.
update public.bank_questions bq set
  options = coalesce(d.opts, '[]'::jsonb),
  explanation = nullif(trim(coalesce(q.explanation, '')), ''),
  category = case when q.category in ('v','g','e','l') then q.category end
from public.questions q
join public.study_banks b on b.title = '我的原有題庫 · 599 題'
join public.member_profiles p on p.user_id = b.owner_id and p.role = 'owner'
left join lateral (
  select jsonb_agg(z.opt order by z.ord) opts
  from (
    select u.opt, u.ord from unnest(q.options) with ordinality u(opt, ord)
    where coalesce(trim(u.opt), '') <> '' and u.opt <> coalesce(q.answer, '')
    order by u.ord limit 3
  ) z
) d on true
where bq.bank_id = b.id and bq.id = q.source_key;

insert into public.member_attempts(user_id,event_id,bank_id,question_id,attempted_at,study_day,correct,level,skill)
select e.owner_id, e.event_id, b.id, e.question_key, e.attempted_at, e.study_day, e.correct, bq.level, bq.skill
from public.legacy_pwa_events e
join public.member_profiles p on p.user_id = e.owner_id and p.role = 'owner'
join public.study_banks b on b.owner_id = e.owner_id and b.title = '我的原有題庫 · 599 題'
join public.bank_questions bq on bq.bank_id = b.id and bq.id = e.question_key
on conflict (user_id, event_id) do nothing;

CREATE OR REPLACE FUNCTION nihongo_private.member_api(p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'nihongo_private'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_profile public.member_profiles%rowtype;
  v_bank uuid;
  v_result jsonb;
  v_total integer;
  v_correct integer;
  v_estimated text;
  v_by_level jsonb;
  v_by_skill jsonb := '{}'::jsonb;
  v_skill text;
  v_skill_total integer;
  v_skill_correct integer;
  v_skill_estimated text;
  v_email text;
  v_target uuid;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select * into v_profile from public.member_profiles where user_id=v_uid;
  if not found then raise exception 'Account has not been approved' using errcode='42501'; end if;

  case p_action
    when 'profile' then
      return jsonb_build_object('role',v_profile.role,'daily_goal',v_profile.daily_goal);

    when 'banks' then
      return coalesce((
        select jsonb_agg(jsonb_build_object(
          'id',b.id,'title',b.title,'visibility',b.visibility,'mine',b.owner_id=v_uid
        ) order by b.created_at,b.title)
        from public.study_banks b
        where b.owner_id=v_uid or (b.visibility='shared' and v_profile.role='member')
      ),'[]'::jsonb);

    when 'questions' then
      v_bank := (p_data->>'bank')::uuid;
      if not exists(select 1 from public.study_banks b where b.id=v_bank and
        (b.owner_id=v_uid or (b.visibility='shared' and v_profile.role='member'))) then
        raise exception 'Question bank is not available' using errcode='42501';
      end if;
      return coalesce((
        select jsonb_agg(jsonb_build_object('id',q.id,'prompt',q.prompt,'answer',q.answer,'level',q.level,'skill',q.skill,
          'options',q.options,'explanation',q.explanation,'category',q.category) order by q.created_at,q.id)
        from public.bank_questions q where q.bank_id=v_bank
      ),'[]'::jsonb);

    when 'attempts' then
      return coalesce((
        select jsonb_agg(jsonb_build_object(
          'cursor',a.cursor,
          'event',jsonb_build_object(
            'id',a.event_id,'bank',a.bank_id,'qid',a.question_id,
            'at',a.attempted_at,'day',a.study_day,'ok',a.correct,
            'typed',a.typed_answer,'mode',a.answer_mode,'assessment',a.assessment,
            'level',a.level,'skill',a.skill
          )
        ) order by a.cursor)
        from (select * from public.member_attempts where user_id=v_uid and cursor>coalesce((p_data->>'after')::bigint,0) order by cursor limit 500) a
      ),'[]'::jsonb);

    when 'record' then
      v_bank := (p_data->>'bank')::uuid;
      if not exists(select 1 from public.study_banks b where b.id=v_bank and
        (b.owner_id=v_uid or (b.visibility='shared' and v_profile.role='member'))) then
        raise exception 'Question bank is not available' using errcode='42501';
      end if;
      if not exists(select 1 from public.bank_questions q where q.bank_id=v_bank and q.id=p_data->>'qid') then
        raise exception 'Question is not in this bank';
      end if;
      insert into public.member_attempts(user_id,event_id,bank_id,question_id,attempted_at,study_day,correct,typed_answer,answer_mode,assessment,level,skill)
      values(v_uid,p_data->>'id',v_bank,p_data->>'qid',
        coalesce((p_data->>'at')::timestamptz,now()),
        coalesce((p_data->>'day')::date,(now() at time zone 'Asia/Tokyo')::date),
        coalesce((p_data->>'ok')::boolean,false),p_data->>'typed',p_data->>'mode',
        p_data->>'assessment',p_data->>'level',p_data->>'skill')
      on conflict(user_id,event_id) do nothing;
      return jsonb_build_object('ok',true);

    when 'goal' then
      update public.member_profiles set daily_goal=(p_data->>'goal')::integer
      where user_id=v_uid and (p_data->>'goal')::integer between 1 and 200;
      if not found then raise exception 'Daily goal must be between 1 and 200'; end if;
      return jsonb_build_object('ok',true);

    when 'level_set' then
      if coalesce(p_data->>'level','unknown') not in ('unknown','N5','N4','N3','N2','N1') then
        raise exception 'Invalid JLPT level';
      end if;
      update public.member_profiles set declared_level=coalesce(p_data->>'level','unknown') where user_id=v_uid;
      return jsonb_build_object('ok',true);

    when 'level_profile' then
      return jsonb_build_object('declared',v_profile.declared_level,'result',v_profile.level_result);

    when 'invite' then
      if v_profile.role <> 'owner' then raise exception 'Owner permission required' using errcode='42501'; end if;
      v_email := lower(trim(p_data->>'email'));
      if v_email is null or v_email='' then raise exception 'Email is required'; end if;
      select id into v_target from auth.users
        where lower(email)=v_email and email_confirmed_at is not null
        order by created_at limit 1;
      if v_target is null then raise exception 'Create and confirm this account in Supabase Authentication first'; end if;
      insert into public.member_profiles(user_id,role)
      values(v_target,'member')
      on conflict(user_id) do update set role=case when public.member_profiles.role='owner' then 'owner' else 'member' end;
      return jsonb_build_object('ok',true);

    when 'create_bank' then
      insert into public.study_banks(owner_id,title,visibility)
      values(v_uid,trim(p_data->>'title'),'private')
      returning id into v_bank;
      return jsonb_build_object('id',v_bank);

    when 'visibility' then
      v_bank := (p_data->>'bank')::uuid;
      if p_data->>'visibility' not in ('private','shared') then raise exception 'Invalid visibility'; end if;
      update public.study_banks set visibility=p_data->>'visibility'
      where id=v_bank and owner_id=v_uid;
      if not found then raise exception 'Only the bank owner can change sharing'; end if;
      return jsonb_build_object('ok',true);

    when 'put_questions' then
      v_bank := (p_data->>'bank')::uuid;
      if not exists(select 1 from public.study_banks where id=v_bank and owner_id=v_uid) then
        raise exception 'Only the bank owner can add questions' using errcode='42501';
      end if;
      if jsonb_typeof(p_data->'questions') <> 'array' or jsonb_array_length(p_data->'questions')>300 then
        raise exception 'Provide up to 300 questions';
      end if;
      insert into public.bank_questions(id,bank_id,prompt,answer,level,skill,options,explanation)
      select x.id,v_bank,x.prompt,x.answer,x.level,x.skill,
        coalesce((select jsonb_agg(z.value order by z.n) from (
            select left(trim(o.value),500) as value,o.n
            from jsonb_array_elements_text(case when jsonb_typeof(x.options)='array' then x.options else '[]'::jsonb end)
              with ordinality o(value,n)
            where trim(o.value)<>'' order by o.n limit 3) z),'[]'::jsonb),
        nullif(left(trim(x.explanation),2000),'')
      from jsonb_to_recordset(p_data->'questions') as x(id text,prompt text,answer text,level text,skill text,options jsonb,explanation text)
      where coalesce(trim(x.id),'')<>'' and coalesce(trim(x.prompt),'')<>'' and coalesce(trim(x.answer),'')<>''
      on conflict(bank_id,id) do update set prompt=excluded.prompt,answer=excluded.answer,level=excluded.level,skill=excluded.skill,
        options=excluded.options,explanation=excluded.explanation;
      return jsonb_build_object('ok',true);

    when 'diagnostic_items' then
      if (select count(*) from public.diagnostic_questions where enabled)=0 then
        raise exception 'Diagnostic question bank is empty';
      end if;
      return coalesce((
        select jsonb_agg(jsonb_build_object('id',d.id,'level',d.level,'skill',d.skill,'prompt',d.prompt,'options',d.options) order by
          array_position(array['N5','N4','N3','N2','N1'],d.level),d.skill,d.source_key)
        from public.diagnostic_questions d where d.enabled
      ),'[]'::jsonb);

    when 'diagnostic_submit' then
      if jsonb_typeof(p_data->'answers') <> 'array' or jsonb_array_length(p_data->'answers')<>30 then
        raise exception 'Exactly 30 answers are required';
      end if;
      select count(*),count(*) filter(where d.answer_index=(a.choice)::integer)
      into v_total,v_correct
      from jsonb_to_recordset(p_data->'answers') as a(id uuid,choice integer)
      join public.diagnostic_questions d on d.id=a.id and d.enabled;
      if v_total<>30 then raise exception 'Diagnostic answers are incomplete or invalid'; end if;

      select coalesce(jsonb_object_agg(level,jsonb_build_object('correct',correct,'total',total)),'{}'::jsonb)
      into v_by_level
      from (
        select d.level,count(*) filter(where d.answer_index=a.choice) correct,count(*) total
        from jsonb_to_recordset(p_data->'answers') as a(id uuid,choice integer)
        join public.diagnostic_questions d on d.id=a.id and d.enabled
        group by d.level
      ) s;

      foreach v_skill in array array['vocabulary','grammar','reading'] loop
        select count(*) filter(where d.answer_index=a.choice),count(*)
        into v_skill_correct,v_skill_total
        from jsonb_to_recordset(p_data->'answers') as a(id uuid,choice integer)
        join public.diagnostic_questions d on d.id=a.id and d.enabled
        where d.skill=v_skill;
        select d.level into v_skill_estimated
        from public.diagnostic_questions d
        join jsonb_to_recordset(p_data->'answers') as a(id uuid,choice integer) on a.id=d.id
        where d.enabled and d.skill=v_skill
        group by d.level
        having count(*) filter(where d.answer_index=a.choice)>=1
        order by array_position(array['N5','N4','N3','N2','N1'],d.level) desc
        limit 1;
        v_by_skill := v_by_skill || jsonb_build_object(v_skill,jsonb_build_object(
          'correct',coalesce(v_skill_correct,0),'total',coalesce(v_skill_total,0),
          'estimated',coalesce(v_skill_estimated,'N5')));
      end loop;

      select level into v_estimated
      from (
        select d.level,count(*) filter(where d.answer_index=a.choice) correct
        from public.diagnostic_questions d
        join jsonb_to_recordset(p_data->'answers') as a(id uuid,choice integer) on a.id=d.id
        where d.enabled group by d.level
      ) s
      where correct>=4
      order by array_position(array['N5','N4','N3','N2','N1'],level) desc
      limit 1;
      v_estimated := coalesce(v_estimated,'N5');
      v_result := jsonb_build_object(
        'correct',v_correct,'total',v_total,'estimated',v_estimated,
        'basis','按各級 6 題中至少答對 4 題作初步估計；只供學習參考。',
        'by_level',v_by_level,'by_skill',v_by_skill
      );
      update public.member_profiles set level_result=v_result where user_id=v_uid;
      return jsonb_build_object('ok',true);

    else
      raise exception 'Unknown action: %',p_action;
  end case;
end;
$function$;

revoke all on function nihongo_private.member_api(text,jsonb) from public,anon;
grant execute on function nihongo_private.member_api(text,jsonb) to authenticated;
