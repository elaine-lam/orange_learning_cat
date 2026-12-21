
-- Reading Cat member and owner APIs; generated from the verified live schema.
create schema if not exists nihongo_private;
revoke all on schema nihongo_private from public,anon;
grant usage on schema nihongo_private to authenticated;

create table if not exists public.member_profiles(
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null check(role in ('owner','member')),
 daily_goal integer not null default 10 check(daily_goal between 1 and 200),
 declared_level text not null default 'unknown' check(declared_level in ('unknown','N5','N4','N3','N2','N1')),
 level_result jsonb, created_at timestamptz not null default now()
);
create table if not exists public.study_banks(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(char_length(title) between 1 and 100),
 visibility text not null default 'private' check(visibility in ('private','shared')),
 created_at timestamptz not null default now()
);
create table if not exists public.bank_questions(
 id text primary key, bank_id uuid not null references public.study_banks(id) on delete cascade,
 prompt text not null, answer text not null,
 level text check(level is null or level in ('N5','N4','N3','N2','N1')),
 skill text check(skill is null or skill in ('vocabulary','grammar','reading')),
 created_at timestamptz not null default now(), unique(bank_id,id)
);
create table if not exists public.member_attempts(
 cursor bigint generated always as identity unique,
 user_id uuid not null references auth.users(id) on delete cascade,
 event_id text not null, bank_id uuid not null references public.study_banks(id) on delete cascade,
 question_id text not null, attempted_at timestamptz not null, study_day date not null,
 correct boolean not null, typed_answer text, answer_mode text, assessment text,
 level text, skill text, created_at timestamptz not null default now(),
 primary key(user_id,event_id)
);
create table if not exists public.legacy_pwa_events(
 cursor bigint generated always as identity unique,
 owner_id uuid not null references auth.users(id) on delete cascade,
 event_id text not null, question_key text not null, attempted_at timestamptz not null,
 study_day date not null, correct boolean not null, primary key(owner_id,event_id)
);
create table if not exists public.member_learning_notes(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 note_type text, record_date date, item text, reading_or_correction text,
 meaning_or_better_expression text, example_or_explanation text,
 context_or_reason text, source_or_status text, review_date date,
 review_status text, created_at timestamptz not null default now()
);
create index if not exists study_banks_owner_idx on public.study_banks(owner_id);
create index if not exists study_banks_visibility_idx on public.study_banks(visibility);
create index if not exists bank_questions_bank_idx on public.bank_questions(bank_id);
create index if not exists member_attempts_user_cursor_idx on public.member_attempts(user_id,cursor);
create index if not exists member_attempts_bank_idx on public.member_attempts(bank_id);
create index if not exists legacy_pwa_events_owner_cursor_idx on public.legacy_pwa_events(owner_id,cursor);
create index if not exists member_learning_notes_user_idx on public.member_learning_notes(user_id);

alter table public.member_profiles enable row level security;
alter table public.study_banks enable row level security;
alter table public.bank_questions enable row level security;
alter table public.member_attempts enable row level security;
alter table public.legacy_pwa_events enable row level security;
alter table public.member_learning_notes enable row level security;
alter table public.questions enable row level security;
alter table public.attempts enable row level security;
alter table public.diagnostic_questions enable row level security;
alter table public.custom_bank_questions enable row level security;
alter table public.learning_notes enable row level security;
alter table public.study_settings enable row level security;
alter table public.website_releases enable row level security;

revoke all on public.member_profiles,public.study_banks,public.bank_questions,public.member_attempts,
 public.legacy_pwa_events,public.member_learning_notes,public.questions,public.attempts,
 public.diagnostic_questions,public.custom_bank_questions,public.learning_notes,
 public.study_settings,public.website_releases from anon,authenticated;

insert into public.member_profiles(user_id,role)
select id,'owner' from auth.users
where email_confirmed_at is not null and not exists(select 1 from public.member_profiles)
order by created_at limit 1 on conflict(user_id) do nothing;

insert into public.study_banks(owner_id,title,visibility)
select user_id,'我的原有題庫 · 599 題','private' from public.member_profiles
where role='owner' and not exists(select 1 from public.study_banks where owner_id=member_profiles.user_id and title='我的原有題庫 · 599 題');
insert into public.bank_questions(id,bank_id,prompt,answer,level,skill)
select q.source_key,b.id,q.prompt,coalesce(q.answer,''),
 null,case q.category when 'v' then 'vocabulary' when 'g' then 'grammar' when 'e' then 'reading' else null end
from public.questions q join public.study_banks b on b.title='我的原有題庫 · 599 題'
join public.member_profiles p on p.user_id=b.owner_id and p.role='owner'
on conflict(bank_id,id) do nothing;

insert into public.member_attempts(user_id,event_id,bank_id,question_id,attempted_at,study_day,correct,typed_answer,answer_mode,assessment,level,skill)
select p.user_id,'imported-'||a.id::text,b.id,q.source_key,a.created_at,
 (a.created_at at time zone 'Asia/Tokyo')::date,coalesce(a.correct,false),
 a.typed_answer,a.answer_mode,a.assessment,null,
 case q.category when 'v' then 'vocabulary' when 'g' then 'grammar' when 'e' then 'reading' else null end
from public.attempts a join public.questions q on q.id=a.question_id or q.source_key=a.source_question_key
join public.member_profiles p on p.role='owner'
join public.study_banks b on b.owner_id=p.user_id and b.title='我的原有題庫 · 599 題'
on conflict(user_id,event_id) do nothing;

insert into public.legacy_pwa_events(owner_id,event_id,question_key,attempted_at,study_day,correct)
select p.user_id,'imported-'||a.id::text,q.source_key,a.created_at,
 (a.created_at at time zone 'Asia/Tokyo')::date,coalesce(a.correct,false)
from public.attempts a join public.questions q on q.id=a.question_id or q.source_key=a.source_question_key
join public.member_profiles p on p.role='owner'
on conflict(owner_id,event_id) do nothing;

insert into public.study_banks(owner_id,title,visibility)
select p.user_id,'匯入的自訂題目','private' from public.member_profiles p
where p.role='owner' and exists(select 1 from public.custom_bank_questions)
and not exists(select 1 from public.study_banks b where b.owner_id=p.user_id and b.title='匯入的自訂題目');
insert into public.bank_questions(id,bank_id,prompt,answer,level,skill)
select 'custom_'||q.source_key,b.id,q.prompt,coalesce(q.answer,''),q.level,q.skill
from public.custom_bank_questions q join public.study_banks b on b.title='匯入的自訂題目'
join public.member_profiles p on p.user_id=b.owner_id and p.role='owner'
on conflict(bank_id,id) do nothing;
insert into public.member_learning_notes(user_id,note_type,record_date,item,reading_or_correction,meaning_or_better_expression,example_or_explanation,context_or_reason,source_or_status,review_date,review_status)
select p.user_id,n.note_type,n.record_date,n.item,n.reading_or_correction,n.meaning_or_better_expression,
 n.example_or_explanation,n.context_or_reason,n.source_or_status,n.review_date,n.review_status
from public.learning_notes n cross join public.member_profiles p where p.role='owner'
and not exists(select 1 from public.member_learning_notes x where x.user_id=p.user_id
 and coalesce(x.record_date,'0001-01-01')=coalesce(n.record_date,'0001-01-01')
 and coalesce(x.item,'')=coalesce(n.item,'') and coalesce(x.note_type,'')=coalesce(n.note_type,''));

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
        select jsonb_agg(jsonb_build_object('id',q.id,'prompt',q.prompt,'answer',q.answer,'level',q.level,'skill',q.skill) order by q.created_at,q.id)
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
      insert into public.bank_questions(id,bank_id,prompt,answer,level,skill)
      select x.id,v_bank,x.prompt,x.answer,x.level,x.skill
      from jsonb_to_recordset(p_data->'questions') as x(id text,prompt text,answer text,level text,skill text)
      where coalesce(trim(x.id),'')<>'' and coalesce(trim(x.prompt),'')<>'' and coalesce(trim(x.answer),'')<>''
      on conflict(bank_id,id) do update set prompt=excluded.prompt,answer=excluded.answer,level=excluded.level,skill=excluded.skill;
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
$function$

CREATE OR REPLACE FUNCTION nihongo_private.legacy_sync(p_after bigint, p_revision text, p_events jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'nihongo_private'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_rows jsonb;
  v_events jsonb;
  v_ack jsonb;
  v_cursor bigint;
begin
  if v_uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select role into v_role from public.member_profiles where user_id=v_uid;
  if v_role is distinct from 'owner' then raise exception 'Owner permission required' using errcode='42501'; end if;

  if jsonb_typeof(coalesce(p_events,'[]'::jsonb))='array' then
    insert into public.legacy_pwa_events(owner_id,event_id,question_key,attempted_at,study_day,correct)
    select v_uid,e.id,e.qid,e.at::timestamptz,e.day::date,e.ok::boolean
    from jsonb_to_recordset(coalesce(p_events,'[]'::jsonb)) as e(id text,qid text,at text,day text,ok boolean)
    where coalesce(e.id,'')<>'' and coalesce(e.qid,'')<>'' and exists(
      select 1 from public.questions q where q.source_key=e.qid and q.enabled
    )
    on conflict(owner_id,event_id) do nothing;
  end if;

  select coalesce(jsonb_agg(jsonb_build_array(
    q.source_key,coalesce(q.category,'v'),q.prompt,coalesce(q.answer,''),
    coalesce(d.opts->>0,''),coalesce(d.opts->>1,''),coalesce(d.opts->>2,''),
    coalesce(q.explanation,''),coalesce(q.topic,''),'','','true',q.enabled
  ) order by q.source_key),'[]'::jsonb)
  into v_rows
  from public.questions q
  left join lateral (
    select jsonb_agg(z.opt order by z.ord) opts
    from (
      select u.opt,u.ord from unnest(q.options) with ordinality u(opt,ord)
      where u.opt<>coalesce(q.answer,'')
      order by u.ord limit 3
    ) z
  ) d on true
  where q.enabled;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',e.event_id,'qid',e.question_key,'at',e.attempted_at,
    'day',e.study_day,'ok',e.correct
  ) order by e.cursor),'[]'::jsonb),coalesce(max(e.cursor),0)
  into v_events,v_cursor
  from (select * from public.legacy_pwa_events where owner_id=v_uid and cursor>coalesce(p_after,0) order by cursor limit 500) e;

  select coalesce(jsonb_agg(x.id),'[]'::jsonb) into v_ack
  from jsonb_to_recordset(coalesce(p_events,'[]'::jsonb)) as x(id text)
  where exists(select 1 from public.legacy_pwa_events e where e.owner_id=v_uid and e.event_id=x.id);

  return jsonb_build_object(
    'events',v_events,'ack',v_ack,'cursor',coalesce(v_cursor,coalesce(p_after,0)),
    'revision','questions-599-v1','rows',jsonb_build_object('b',v_rows,'s',jsonb_build_array(),'v',jsonb_build_array(),'g',jsonb_build_array(),'e',jsonb_build_array()),
    'more',false
  );
end;
$function$

CREATE OR REPLACE FUNCTION public.nihongo_member_api(p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO 'pg_catalog', 'public'
AS $function$ select nihongo_private.member_api(p_action,p_data); $function$

CREATE OR REPLACE FUNCTION public.nihongo_pwa_sync(p_after bigint, p_revision text, p_events jsonb)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO 'pg_catalog', 'public'
AS $function$ select nihongo_private.legacy_sync(p_after,p_revision,p_events); $function$


revoke all on function nihongo_private.member_api(text,jsonb) from public,anon;
revoke all on function nihongo_private.legacy_sync(bigint,text,jsonb) from public,anon;
grant execute on function nihongo_private.member_api(text,jsonb) to authenticated;
grant execute on function nihongo_private.legacy_sync(bigint,text,jsonb) to authenticated;
revoke all on function public.nihongo_member_api(text,jsonb) from public,anon;
revoke all on function public.nihongo_pwa_sync(bigint,text,jsonb) from public,anon;
grant execute on function public.nihongo_member_api(text,jsonb) to authenticated;
grant execute on function public.nihongo_pwa_sync(bigint,text,jsonb) to authenticated;
do $$ begin
 if to_regprocedure('public.rls_auto_enable()') is not null then
  execute 'revoke all on function public.rls_auto_enable() from public,anon,authenticated';
 end if;
end $$;
