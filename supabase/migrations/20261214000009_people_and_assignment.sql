-- Demo sign-in picks a person by email (stable across reseeds). The compliance
-- lead can hand work to any reviewer; other reviewers can only take it themselves.

alter table users
  add column email text,
  add column is_lead boolean not null default false;

update users set email = lower(replace(split_part(name, ' ', 1), '-', '')) || '@clearpath.example' where email is null;

alter table users
  alter column email set not null,
  add constraint users_email_unique unique (email),
  add constraint only_reviewers_lead check (not is_lead or role = 'reviewer');

create function assign_asset(p_actor uuid, p_asset uuid, p_assignee uuid) returns void
language plpgsql
set search_path = public
as $$
declare
  a assets;
begin
  perform require_role(p_actor, 'reviewer');
  if p_assignee <> p_actor and not exists (select 1 from users where id = p_actor and is_lead) then
    raise exception 'forbidden: only the compliance lead can assign work to someone else' using errcode = 'P0001';
  end if;
  if not exists (select 1 from users where id = p_assignee and role = 'reviewer') then
    raise exception 'invalid_assignee: work can only be assigned to a reviewer' using errcode = 'P0001';
  end if;
  a := lock_asset(p_asset);
  if a.status not in ('submitted', 'in_review') then
    raise exception 'invalid_status: only assets awaiting review can be assigned (status is %)', a.status
      using errcode = 'P0001';
  end if;
  if a.assignee_id = p_assignee then
    return;
  end if;

  update assets set assignee_id = p_assignee, status = 'in_review' where id = p_asset;

  insert into audit_events (asset_id, version_id, actor_id, action, metadata)
  values (p_asset, latest_version_id(p_asset), p_actor, 'assigned',
          jsonb_build_object('previous_assignee_id', a.assignee_id, 'assignee_id', p_assignee));
end;
$$;

revoke execute on function assign_asset(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function assign_asset(uuid, uuid, uuid) to service_role;
