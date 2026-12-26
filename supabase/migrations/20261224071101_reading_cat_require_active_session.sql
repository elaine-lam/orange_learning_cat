create or replace function nihongo_private.require_active_session()
returns void language plpgsql stable security invoker set search_path = '' as $guard$
declare v_uid uuid := auth.uid(); v_sid text := auth.jwt()->>'session_id';
begin
  if v_uid is null or v_sid is null or not exists (
    select 1 from auth.sessions s join auth.users u on u.id=s.user_id
    where s.user_id=v_uid and s.id::text=v_sid
      and (s.not_after is null or s.not_after>now())
      and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
      and u.email_confirmed_at is not null
  ) then
    raise exception 'Active session required; please sign in again' using errcode='42501';
  end if;
end
$guard$;
revoke all on function nihongo_private.require_active_session() from public,anon,authenticated;
do $patch$
declare target regprocedure; src text; marker text := '  if v_uid is null then raise exception ''Authentication required'' using errcode=''42501''; end if;';
begin
  foreach target in array array['nihongo_private.member_api(text,jsonb)'::regprocedure,'nihongo_private.legacy_sync(bigint,text,jsonb)'::regprocedure] loop
    src := pg_get_functiondef(target);
    if position(marker in src)=0 or position('perform nihongo_private.require_active_session();' in src)>0 then
      raise exception 'Unexpected function definition: %',target;
    end if;
    execute replace(src,marker,marker||chr(10)||'  perform nihongo_private.require_active_session();');
  end loop;
end
$patch$;