-- Only the marketer who submitted an asset can resubmit it. Before this, any
-- marketer could add a version to someone else's asset (for example, one
-- affiliate to another affiliate's post).
--
-- Same signature as before, so `create or replace` keeps the existing grant.

create or replace function resubmit_asset(
  p_actor uuid,
  p_asset uuid,
  p_body text,
  p_change_note text,
  p_flags jsonb,
  p_rules_version text
) returns uuid
language plpgsql
set search_path = public
as $$
declare
  a assets;
  v_number int;
  v_version uuid;
  v_count int;
begin
  perform require_role(p_actor, 'marketer');
  a := lock_asset(p_asset);
  if a.created_by <> p_actor then
    raise exception 'forbidden: only the marketer who submitted this asset can resubmit it' using errcode = 'P0001';
  end if;
  if a.status <> 'changes_requested' then
    raise exception 'invalid_status: only assets with changes requested can be resubmitted (status is %)', a.status
      using errcode = 'P0001';
  end if;
  if length(btrim(coalesce(p_change_note, ''))) = 0 then
    raise exception 'missing_note: describe what you changed' using errcode = 'P0001';
  end if;

  select max(version_number) + 1 into v_number from asset_versions where asset_id = p_asset;

  insert into asset_versions (asset_id, version_number, body, change_note, submitted_by)
  values (p_asset, v_number, p_body, btrim(p_change_note), p_actor)
  returning id into v_version;

  v_count := insert_rule_flags(v_version, p_flags);

  update assets
  set status = case when assignee_id is null then 'submitted' else 'in_review' end::asset_status
  where id = p_asset;

  insert into audit_events (asset_id, version_id, actor_id, action, metadata)
  values
    (p_asset, v_version, p_actor, 'resubmitted',
     jsonb_build_object('version_number', v_number, 'change_note', btrim(p_change_note))),
    (p_asset, v_version, null, 'prescreen_completed',
     jsonb_build_object('rules_version', p_rules_version, 'rule_flags', v_count));

  return v_version;
end;
$$;
