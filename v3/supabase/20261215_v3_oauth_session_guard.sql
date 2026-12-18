-- Require a current OAuth session as well as a researcher-registered Google identity.
-- A linked Google identity alone must not make a password session a Google sign-in.
create or replace function private.v3_google_session() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null
    and coalesce((auth.jwt() -> 'amr') @> '[{"method":"oauth"}]'::jsonb, false)
    and exists (select 1 from auth.identities i
      where i.user_id = auth.uid() and i.provider = 'google');
$$;
revoke all on function private.v3_google_session() from public, anon, authenticated;

create or replace function private.v3_participant_id() returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.v3_participants; e text;
begin
  if not private.v3_google_session() then
    raise exception 'Google OAuth sign-in required' using errcode = '42501';
  end if;
  e := lower(coalesce(auth.jwt() ->> 'email', ''));
  select * into p from public.v3_participants where auth_user_id = auth.uid();
  if found then return p.id; end if;
  update public.v3_participants set auth_user_id = auth.uid()
    where expected_email = e and auth_user_id is null returning * into p;
  if not found then raise exception 'No researcher assignment for this Google account' using errcode = '42501'; end if;
  return p.id;
end $$;
revoke all on function private.v3_participant_id() from public, anon, authenticated;

create or replace function public.v3_can_read_package(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.v3_assignments a
    where a.package_path = p_path and (a.researcher_id = auth.uid() or
      (a.status in ('draft','reopened') and private.v3_google_session() and exists
        (select 1 from public.v3_participants p
          where p.id = a.participant_id and p.auth_user_id = auth.uid()))));
$$;
revoke all on function public.v3_can_read_package(text) from public, anon;
grant execute on function public.v3_can_read_package(text) to authenticated;
