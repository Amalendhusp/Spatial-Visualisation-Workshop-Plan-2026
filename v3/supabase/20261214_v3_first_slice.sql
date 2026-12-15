-- Flat↔Form V3 first slice. Apply only to an isolated development database.
-- Bootstrap: create an Auth user, then insert its UUID in public.v3_researchers
-- using an administrator connection. No client may authorize itself.
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end $$;
create schema if not exists private;

create table public.v3_researchers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.v3_participants (
  id uuid primary key default gen_random_uuid(),
  researcher_id uuid not null references public.v3_researchers(user_id),
  code text not null check (length(code) between 2 and 64),
  expected_email text not null check (expected_email = lower(expected_email) and position('@' in expected_email) > 1),
  auth_user_id uuid unique references auth.users(id),
  created_at timestamptz not null default now(),
  unique (researcher_id, code),
  unique (researcher_id, expected_email),
  unique (expected_email)
);
create table public.v3_assignments (
  id uuid primary key default gen_random_uuid(),
  researcher_id uuid not null references public.v3_researchers(user_id),
  participant_id uuid not null references public.v3_participants(id),
  title text not null check (length(title) between 1 and 160),
  package_path text not null unique,
  status text not null default 'draft' check (status in ('draft','submitted','reopened')),
  rev integer not null default 0 check (rev >= 0),
  draft_state jsonb,
  state_updated_at timestamptz,
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  reopened_at timestamptz
);
create index v3_assignments_participant_idx on public.v3_assignments(participant_id);
create table public.v3_submission_revisions (
  assignment_id uuid not null references public.v3_assignments(id),
  revision integer not null check (revision > 0),
  submission_key uuid not null unique,
  state jsonb not null,
  submitted_at timestamptz not null default now(),
  primary key (assignment_id, revision)
);
create table public.v3_assignment_keys (
  assignment_id uuid primary key references public.v3_assignments(id),
  answer_key jsonb not null
);
create table public.v3_audit_events (
  id bigint generated always as identity primary key,
  assignment_id uuid not null references public.v3_assignments(id),
  actor_id uuid not null references auth.users(id),
  event_type text not null check (event_type in ('assigned','draft_saved','submitted','reopened')),
  at timestamptz not null default now(),
  detail jsonb not null default '{}'::jsonb
);
-- Replay and Transcript Analysis can refer to an assignment and final revision.
-- Capture writers are a later slice; no participant writes are granted here.
create table public.v3_interaction_events (
  assignment_id uuid not null references public.v3_assignments(id),
  seq bigint not null,
  occurred_at timestamptz not null,
  elapsed_ms bigint not null check (elapsed_ms >= 0),
  event_type text not null,
  payload jsonb not null,
  primary key (assignment_id, seq)
);
create table public.v3_visual_checkpoints (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.v3_assignments(id),
  occurred_at timestamptz not null,
  elapsed_ms bigint not null check (elapsed_ms >= 0),
  workspace jsonb not null,
  private_asset_path text
);

alter table public.v3_researchers enable row level security;
alter table public.v3_participants enable row level security;
alter table public.v3_assignments enable row level security;
alter table public.v3_submission_revisions enable row level security;
alter table public.v3_assignment_keys enable row level security;
alter table public.v3_audit_events enable row level security;
alter table public.v3_interaction_events enable row level security;
alter table public.v3_visual_checkpoints enable row level security;
revoke all on public.v3_researchers, public.v3_participants, public.v3_assignments,
  public.v3_submission_revisions, public.v3_assignment_keys, public.v3_audit_events,
  public.v3_interaction_events, public.v3_visual_checkpoints from anon, authenticated;
grant select on public.v3_researchers, public.v3_participants, public.v3_assignments,
  public.v3_submission_revisions, public.v3_assignment_keys, public.v3_audit_events,
  public.v3_interaction_events, public.v3_visual_checkpoints to authenticated;
create policy v3_researcher_self on public.v3_researchers for select to authenticated using (user_id = (select auth.uid()));
create policy v3_researcher_participants on public.v3_participants for select to authenticated using (researcher_id = (select auth.uid()));
create policy v3_researcher_assignments on public.v3_assignments for select to authenticated using (researcher_id = (select auth.uid()));
create policy v3_researcher_revisions on public.v3_submission_revisions for select to authenticated using (
  exists (select 1 from public.v3_assignments a where a.id = assignment_id and a.researcher_id = (select auth.uid()))
);
create policy v3_researcher_keys on public.v3_assignment_keys for select to authenticated using (
  exists (select 1 from public.v3_assignments a where a.id = assignment_id and a.researcher_id = (select auth.uid()))
);
create policy v3_researcher_audit on public.v3_audit_events for select to authenticated using (
  exists (select 1 from public.v3_assignments a where a.id = assignment_id and a.researcher_id = (select auth.uid()))
);
create policy v3_researcher_events on public.v3_interaction_events for select to authenticated using (
  exists (select 1 from public.v3_assignments a where a.id = assignment_id and a.researcher_id = (select auth.uid()))
);
create policy v3_researcher_checkpoints on public.v3_visual_checkpoints for select to authenticated using (
  exists (select 1 from public.v3_assignments a where a.id = assignment_id and a.researcher_id = (select auth.uid()))
);

create function public.v3_is_researcher() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.v3_researchers where user_id = auth.uid());
$$;
create function public.v3_authorize_researcher(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.v3_is_researcher() then raise exception 'Researcher authorization required' using errcode = '42501'; end if;
  if not exists (select 1 from auth.users where id=p_user) then raise exception 'Auth account not found' using errcode = '22023'; end if;
  insert into public.v3_researchers(user_id) values (p_user) on conflict do nothing;
  return true;
end $$;
create function private.v3_participant_id() returns uuid language plpgsql security definer set search_path = '' as $$
declare p public.v3_participants; e text;
begin
  if auth.uid() is null or not exists (select 1 from auth.identities where user_id = auth.uid() and provider = 'google') then
    raise exception 'Google sign-in required' using errcode = '42501';
  end if;
  e := lower(coalesce(auth.jwt() ->> 'email', ''));
  select * into p from public.v3_participants where auth_user_id = auth.uid();
  if found then return p.id; end if;
  -- The researcher controls this email binding; the signed JWT supplies the email.
  update public.v3_participants set auth_user_id = auth.uid()
    where expected_email = e and auth_user_id is null returning * into p;
  if not found then raise exception 'No researcher assignment for this Google account' using errcode = '42501'; end if;
  return p.id;
end $$;
revoke all on function private.v3_participant_id() from public, anon, authenticated;

create function public.v3_register_participant(p_code text, p_email text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.v3_participants;
begin
  if not public.v3_is_researcher() then raise exception 'Researcher authorization required' using errcode = '42501'; end if;
  if p_code is null or length(trim(p_code)) not between 2 and 64 or p_email is null or position('@' in p_email) < 2 then
    raise exception 'Valid code and email required' using errcode = '22023';
  end if;
  insert into public.v3_participants(researcher_id, code, expected_email)
    values (auth.uid(), trim(p_code), lower(trim(p_email)))
    on conflict (researcher_id, code) do update set code = excluded.code
    returning * into p;
  if p.expected_email <> lower(trim(p_email)) then raise exception 'Code already belongs to another email' using errcode = '23505'; end if;
  return p.id;
end $$;

create function public.v3_assign_task(p_participant uuid, p_package_path text, p_title text, p_answer_key jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare a public.v3_assignments;
begin
  if not public.v3_is_researcher() then raise exception 'Researcher authorization required' using errcode = '42501'; end if;
  if p_package_path is null or p_package_path not like auth.uid()::text || '/%' then raise exception 'Invalid private package path' using errcode = '22023'; end if;
  if not exists (select 1 from public.v3_participants where id=p_participant and researcher_id=auth.uid()) then raise exception 'Participant not registered' using errcode = '42501'; end if;
  if not exists (select 1 from storage.objects where bucket_id='v3_packages' and name=p_package_path) then raise exception 'Package upload missing' using errcode = '22023'; end if;
  insert into public.v3_assignments(researcher_id,participant_id,title,package_path)
    values (auth.uid(),p_participant,coalesce(nullif(trim(p_title),''),'Workshop task'),p_package_path) returning * into a;
  insert into public.v3_assignment_keys(assignment_id,answer_key) values (a.id,coalesce(p_answer_key,'{}'::jsonb));
  insert into public.v3_audit_events(assignment_id,actor_id,event_type) values (a.id,auth.uid(),'assigned');
  return a.id;
end $$;

create function public.v3_get_assignment(p_assignment uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.v3_assignments; pid uuid;
begin
  pid := private.v3_participant_id();
  select * into a from public.v3_assignments where id=p_assignment and participant_id=pid and status in ('draft','reopened');
  if not found then raise exception 'Assignment unavailable' using errcode = '42501'; end if;
  return jsonb_build_object('id',a.id,'label',(select code from public.v3_participants where id=pid),
    'title',a.title,'package_path',a.package_path,'state',a.draft_state,'rev',a.rev,'status',a.status);
end $$;

create function public.v3_my_assignments() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  pid := private.v3_participant_id();
  return coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'status',status,'updated_at',state_updated_at) order by created_at)
    from public.v3_assignments where participant_id=pid and status in ('draft','reopened')), '[]'::jsonb);
end $$;

create function public.v3_save_draft(p_assignment uuid, p_state jsonb, p_rev integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.v3_assignments; pid uuid;
begin
  pid := private.v3_participant_id();
  if p_state is null or octet_length(p_state::text) > 8000000 then raise exception 'Draft missing or too large' using errcode = '22023'; end if;
  update public.v3_assignments set draft_state=p_state, rev=rev+1, state_updated_at=now()
    where id=p_assignment and participant_id=pid and status in ('draft','reopened') and rev=p_rev returning * into a;
  if not found then raise exception 'Draft unavailable or revision conflict' using errcode = '42501'; end if;
  insert into public.v3_audit_events(assignment_id,actor_id,event_type,detail)
    values (a.id,auth.uid(),'draft_saved',jsonb_build_object('rev',a.rev));
  return jsonb_build_object('ok',true,'rev',a.rev);
end $$;

create function public.v3_submit(p_assignment uuid, p_state jsonb, p_rev integer, p_submission_key uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.v3_assignments; pid uuid; n integer; existing public.v3_submission_revisions;
begin
  pid := private.v3_participant_id();
  if p_state is null or octet_length(p_state::text) > 8000000 then raise exception 'Submission missing or too large' using errcode = '22023'; end if;
  select * into a from public.v3_assignments where id=p_assignment and participant_id=pid for update;
  if not found then raise exception 'Assignment unavailable' using errcode = '42501'; end if;
  select * into existing from public.v3_submission_revisions where assignment_id=a.id and submission_key=p_submission_key;
  if found then return jsonb_build_object('ok',true,'rev',a.rev,'revision',existing.revision); end if;
  if p_submission_key is null or a.status not in ('draft','reopened') or a.rev <> p_rev then raise exception 'Submission unavailable or revision conflict' using errcode = '42501'; end if;
  select coalesce(max(revision),0)+1 into n from public.v3_submission_revisions where assignment_id=a.id;
  insert into public.v3_submission_revisions(assignment_id,revision,submission_key,state) values (a.id,n,p_submission_key,p_state);
  update public.v3_assignments set status='submitted',draft_state=null,rev=rev+1,submitted_at=now(),state_updated_at=now() where id=a.id;
  insert into public.v3_audit_events(assignment_id,actor_id,event_type,detail)
    values (a.id,auth.uid(),'submitted',jsonb_build_object('revision',n));
  return jsonb_build_object('ok',true,'rev',a.rev+1,'revision',n);
end $$;

create function public.v3_receipt(p_assignment uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.v3_assignments; pid uuid;
begin
  pid := private.v3_participant_id();
  select * into a from public.v3_assignments where id=p_assignment and participant_id=pid;
  if not found then raise exception 'Assignment unavailable' using errcode = '42501'; end if;
  return jsonb_build_object('status',a.status,'submitted_at',a.submitted_at,
    'revision',(select max(revision) from public.v3_submission_revisions where assignment_id=a.id));
end $$;

create function public.v3_reopen(p_assignment uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.v3_assignments; s public.v3_submission_revisions; restored jsonb; stage_key text; first_stage text;
begin
  if not public.v3_is_researcher() then raise exception 'Researcher authorization required' using errcode = '42501'; end if;
  if length(trim(coalesce(p_reason,''))) < 3 then raise exception 'Reopening reason required' using errcode = '22023'; end if;
  select * into a from public.v3_assignments where id=p_assignment and researcher_id=auth.uid() for update;
  if not found or a.status <> 'submitted' then raise exception 'Submitted assignment required' using errcode = '42501'; end if;
  select * into s from public.v3_submission_revisions where assignment_id=a.id order by revision desc limit 1;
  restored := s.state;
  for stage_key in select key from jsonb_each(coalesce(restored->'stages','{}'::jsonb))
    where value->>'assigned' = 'true' loop
    restored := jsonb_set(restored,array['stages',stage_key,'completed'],'false'::jsonb,true);
    restored := jsonb_set(restored,array['stages',stage_key,'response','submittedAt'],'null'::jsonb,true);
  end loop;
  select key into first_stage from (values ('pretest',1),('s1',2),('s1a',3),('s1b',4),('s2',5),('s3',6),('posttest',7)) as o(key,ord)
    where restored->'stages'->key->>'assigned' = 'true' order by ord limit 1;
  restored := jsonb_set(restored,'{progress,completedStages}','[]'::jsonb,true);
  restored := jsonb_set(restored,'{progress,currentStage}',to_jsonb(first_stage),true);
  restored := jsonb_set(restored,'{progress,currentScreen}','"brief"'::jsonb,true);
  restored := jsonb_set(restored,'{progress,workshopFinalized}','false'::jsonb,true);
  restored := jsonb_set(restored,'{progress,finalizedAt}','null'::jsonb,true);
  update public.v3_assignments set status='reopened',
    draft_state=restored,rev=rev+1,reopened_at=now() where id=a.id;
  insert into public.v3_audit_events(assignment_id,actor_id,event_type,detail)
    values (a.id,auth.uid(),'reopened',jsonb_build_object('reason',trim(p_reason),'from_revision',s.revision));
  return jsonb_build_object('ok',true,'rev',a.rev+1,'from_revision',s.revision);
end $$;

create function public.v3_list_assignments() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.v3_is_researcher() then raise exception 'Researcher authorization required' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'code',a.id,'label',p.code,'title',a.title,
    'status',a.status,'rev',a.rev,'state_updated_at',a.state_updated_at,'created_at',a.created_at) order by a.created_at desc)
    from public.v3_assignments a join public.v3_participants p on p.id=a.participant_id where a.researcher_id=auth.uid()),'[]'::jsonb);
end $$;
create function public.v3_researcher_evidence(p_assignment uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.v3_assignments;
begin
  select * into a from public.v3_assignments where id=p_assignment and researcher_id=auth.uid();
  if not found then raise exception 'Researcher authorization required' using errcode = '42501'; end if;
  return jsonb_build_object('status',a.status,'rev',a.rev,'state',a.draft_state,
    'answer_key',(select answer_key from public.v3_assignment_keys where assignment_id=a.id),
    'revisions',coalesce((select jsonb_agg(jsonb_build_object('revision',revision,'state',state,'submitted_at',submitted_at) order by revision)
      from public.v3_submission_revisions where assignment_id=a.id),'[]'::jsonb));
end $$;

create function public.v3_researcher_package_path(p_assignment uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare result text;
begin
  select package_path into result from public.v3_assignments where id=p_assignment and researcher_id=auth.uid();
  if result is null then raise exception 'Researcher authorization required' using errcode = '42501'; end if;
  return result;
end $$;

create function public.v3_can_read_package(p_path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.v3_assignments a
    where a.package_path=p_path and (a.researcher_id=auth.uid() or
      (a.status in ('draft','reopened') and exists
        (select 1 from public.v3_participants p where p.id=a.participant_id and p.auth_user_id=auth.uid()
          and exists (select 1 from auth.identities i where i.user_id=auth.uid() and i.provider='google')))));
$$;
insert into storage.buckets(id,name,public,file_size_limit)
  values ('v3_packages','v3_packages',false,52428800) on conflict (id) do nothing;
create policy v3_private_package_read on storage.objects for select to authenticated
  using (bucket_id='v3_packages' and public.v3_can_read_package(name));
create policy v3_private_package_upload on storage.objects for insert to authenticated
  with check (bucket_id='v3_packages' and public.v3_is_researcher() and name like auth.uid()::text || '/%');
create policy v3_private_package_delete on storage.objects for delete to authenticated
  using (bucket_id='v3_packages' and public.v3_is_researcher() and name like auth.uid()::text || '/%');

revoke all on function public.v3_is_researcher(), public.v3_authorize_researcher(uuid), public.v3_register_participant(text,text),
  public.v3_assign_task(uuid,text,text,jsonb), public.v3_get_assignment(uuid), public.v3_my_assignments(),
  public.v3_save_draft(uuid,jsonb,integer), public.v3_submit(uuid,jsonb,integer,uuid), public.v3_receipt(uuid),
  public.v3_reopen(uuid,text), public.v3_list_assignments(),
  public.v3_researcher_evidence(uuid), public.v3_researcher_package_path(uuid), public.v3_can_read_package(text) from public, anon;
grant execute on function public.v3_is_researcher(), public.v3_authorize_researcher(uuid), public.v3_register_participant(text,text),
  public.v3_assign_task(uuid,text,text,jsonb), public.v3_get_assignment(uuid), public.v3_my_assignments(),
  public.v3_save_draft(uuid,jsonb,integer), public.v3_submit(uuid,jsonb,integer,uuid), public.v3_receipt(uuid),
  public.v3_reopen(uuid,text), public.v3_list_assignments(),
  public.v3_researcher_evidence(uuid), public.v3_researcher_package_path(uuid), public.v3_can_read_package(text) to authenticated;
