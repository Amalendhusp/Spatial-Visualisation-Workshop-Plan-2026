-- V3 state integrity. Dynamic responses are scoped to the registered pseudonym.
create function private.v3_validate_state(p_assignment uuid, p_participant uuid, p_state jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare code text; secret jsonb; stage record;
begin
  select p.code, k.answer_key into code, secret
    from public.v3_assignments a
    join public.v3_participants p on p.id=a.participant_id
    join public.v3_assignment_keys k on k.assignment_id=a.id
    where a.id=p_assignment and a.participant_id=p_participant;
  if code is null then raise exception 'Assignment unavailable' using errcode = '42501'; end if;
  if jsonb_typeof(p_state) is distinct from 'object' or p_state->>'schemaVersion' is distinct from '6'
     or p_state->'participant'->>'code' is distinct from code
     or p_state->'participant'->>'id' is distinct from code
     or p_state->'participant'->>'name' is distinct from code
     or jsonb_typeof(p_state->'stages') is distinct from 'object' then
    raise exception 'Invalid participant state' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_object_keys(p_state) k
      where k in ('mode','share','consent','createdAt','version','requires','packageMode')) then
    raise exception 'Static package fields cannot be changed' using errcode = '22023';
  end if;
  for stage in select key,value from jsonb_each(p_state->'stages') loop
    if secret->stage.key is null or jsonb_typeof(stage.value) is distinct from 'object'
       or exists (select 1 from jsonb_object_keys(stage.value) k
          where k in ('assigned','cx','styleLine','placement','placementScale','build','garment','tray','individualPanelTray')) then
      raise exception 'Static stage fields cannot be changed' using errcode = '22023';
    end if;
  end loop;
end $$;
revoke all on function private.v3_validate_state(uuid,uuid,jsonb) from public, anon, authenticated;

create or replace function public.v3_save_draft(p_assignment uuid, p_state jsonb, p_rev integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.v3_assignments; pid uuid;
begin
  pid := private.v3_participant_id();
  if p_state is null or octet_length(p_state::text) > 8000000 then raise exception 'Draft missing or too large' using errcode = '22023'; end if;
  perform private.v3_validate_state(p_assignment,pid,p_state);
  update public.v3_assignments set draft_state=p_state, rev=rev+1, state_updated_at=now()
    where id=p_assignment and participant_id=pid and status in ('draft','reopened') and rev=p_rev returning * into a;
  if not found then raise exception 'Draft unavailable or revision conflict' using errcode = '42501'; end if;
  insert into public.v3_audit_events(assignment_id,actor_id,event_type,detail)
    values (a.id,auth.uid(),'draft_saved',jsonb_build_object('rev',a.rev));
  return jsonb_build_object('ok',true,'rev',a.rev);
end $$;

create or replace function public.v3_submit(p_assignment uuid, p_state jsonb, p_rev integer, p_submission_key uuid) returns jsonb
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
  perform private.v3_validate_state(p_assignment,pid,p_state);
  select coalesce(max(revision),0)+1 into n from public.v3_submission_revisions where assignment_id=a.id;
  insert into public.v3_submission_revisions(assignment_id,revision,submission_key,state) values (a.id,n,p_submission_key,p_state);
  update public.v3_assignments set status='submitted',draft_state=null,rev=rev+1,submitted_at=now(),state_updated_at=now() where id=a.id;
  insert into public.v3_audit_events(assignment_id,actor_id,event_type,detail)
    values (a.id,auth.uid(),'submitted',jsonb_build_object('revision',n));
  return jsonb_build_object('ok',true,'rev',a.rev+1,'revision',n);
end $$;
