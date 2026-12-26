create table nihongo_private.sentence_reviews (
 user_id uuid not null references auth.users(id) on delete cascade,
 event_id text not null check(event_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 bank_id uuid not null,
 question_id text not null,
 attempted_at timestamptz not null,
 study_day date not null,
 typed_answer text not null check(length(btrim(typed_answer)) between 1 and 600),
 prompt_snapshot text not null,
 reference_snapshot text not null,
 level text,
 skill text,
 created_at timestamptz not null default now(),
 verdict text check(verdict in ('natural','acceptable','grammar','meaning')),
 feedback text,
 reviewed_at timestamptz,
 primary key(user_id,event_id),
 check ((verdict is null and feedback is null and reviewed_at is null) or (verdict is not null and feedback is not null and reviewed_at is not null))
);
alter table nihongo_private.sentence_reviews enable row level security;
revoke all on nihongo_private.sentence_reviews from public,anon,authenticated;
create index sentence_reviews_pending_idx on nihongo_private.sentence_reviews(user_id,created_at) where reviewed_at is null;
create function nihongo_private.resolve_sentence_review(p_user uuid,p_event text,p_verdict text,p_feedback text)
returns void language plpgsql security invoker set search_path='' as $resolve$
declare r nihongo_private.sentence_reviews%rowtype;
begin
 if p_verdict is null or p_verdict not in ('natural','acceptable','grammar','meaning') or length(btrim(coalesce(p_feedback,''))) not between 1 and 4000 then raise exception 'Invalid review'; end if;
 select * into strict r from nihongo_private.sentence_reviews where user_id=p_user and event_id=p_event for update;
 if r.reviewed_at is not null then
   if r.verdict=p_verdict and r.feedback=p_feedback then return; end if;
   raise exception 'Review already resolved';
 end if;
 if not exists(select 1 from public.study_banks b where b.id=r.bank_id) then raise exception 'Original bank no longer exists';end if;
 insert into public.member_attempts(user_id,event_id,bank_id,question_id,attempted_at,study_day,correct,typed_answer,answer_mode,assessment,level,skill)
 values(r.user_id,r.event_id,r.bank_id,r.question_id,r.attempted_at,r.study_day,p_verdict in ('natural','acceptable'),r.typed_answer,'sentence','ai_review',r.level,r.skill);
 update nihongo_private.sentence_reviews set verdict=p_verdict,feedback=p_feedback,reviewed_at=now() where user_id=p_user and event_id=p_event;
end $resolve$;
revoke all on function nihongo_private.resolve_sentence_review(uuid,text,text,text) from public,anon,authenticated;
do $patch$
declare src text:=pg_get_functiondef('nihongo_private.member_api(text,jsonb)'::regprocedure);
 marker text:='    when ''record'' then';
 insert_marker text:='      insert into public.member_attempts(user_id,event_id,bank_id,question_id,attempted_at,study_day,correct,typed_answer,answer_mode,assessment,level,skill)';
begin
 if position(marker in src)=0 or position(insert_marker in src)=0 or position('sentence_reviews' in src)>0 then raise exception 'Unexpected member API definition'; end if;
 src:=replace(src,marker,$reviews$    when 'reviews' then
      return coalesce((select jsonb_agg(jsonb_build_object('id',r.event_id,'bank',r.bank_id,'qid',r.question_id,'at',r.attempted_at,'day',r.study_day,'typed',r.typed_answer,'mode','sentence','assessment','pending','ok',null,'level',r.level,'skill',r.skill,'prompt',r.prompt_snapshot,'reference',r.reference_snapshot,'verdict',r.verdict,'feedback',r.feedback,'reviewed_at',r.reviewed_at) order by r.created_at,r.event_id) from nihongo_private.sentence_reviews r where r.user_id=v_uid),'[]'::jsonb);
    when 'record' then$reviews$);
 src:=replace(src,insert_marker,$pending$      if p_data->>'assessment'='pending' then
        if p_data->>'mode' is distinct from 'sentence' or jsonb_typeof(p_data->'ok') is distinct from 'null' or length(btrim(coalesce(p_data->>'typed',''))) not between 1 and 600 or length(coalesce(p_data->>'typed',''))>600 or coalesce(p_data->>'id','') !~ '^[A-Za-z0-9_-]{1,100}$' then raise exception 'Invalid pending sentence'; end if;
        if exists(select 1 from public.member_attempts where user_id=v_uid and event_id=p_data->>'id') and not exists(select 1 from nihongo_private.sentence_reviews where user_id=v_uid and event_id=p_data->>'id') then raise exception 'Event already graded';end if;
        insert into nihongo_private.sentence_reviews(user_id,event_id,bank_id,question_id,attempted_at,study_day,typed_answer,prompt_snapshot,reference_snapshot,level,skill)
        select v_uid,p_data->>'id',v_bank,q.id,coalesce((p_data->>'at')::timestamptz,now()),coalesce((p_data->>'day')::date,(now() at time zone 'Asia/Tokyo')::date),p_data->>'typed',left(coalesce(nullif(p_data->>'prompt',''),q.prompt),4000),left(coalesce(nullif(p_data->>'reference',''),q.answer),4000),q.level,q.skill from public.bank_questions q where q.bank_id=v_bank and q.id=p_data->>'qid'
        on conflict(user_id,event_id) do nothing;
        return jsonb_build_object('ok',true);
      end if;
      if p_data->>'assessment'='ai_review' then raise exception 'Reserved assessment type'; end if;
      if exists(select 1 from nihongo_private.sentence_reviews where user_id=v_uid and event_id=p_data->>'id') then raise exception 'Event already submitted for review';end if;
$pending$||insert_marker);
 execute src;
end $patch$;