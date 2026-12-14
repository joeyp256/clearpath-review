-- A reviewer's dismissal carries over to the next version when the same rule
-- matches the same text again, so a resubmission never asks for the same
-- decision twice. Confirmed issues are not carried: if they are still in the
-- copy they stay open. A rule whose severity changed needs a fresh decision.

alter table flags add column carried_from uuid references flags(id);

create function carry_dismissals(p_version uuid) returns int
language plpgsql
set search_path = public
as $$
declare
  v_asset uuid;
  v_number int;
  v_previous uuid;
  n int;
begin
  select asset_id, version_number into v_asset, v_number from asset_versions where id = p_version;
  select id into v_previous from asset_versions where asset_id = v_asset and version_number = v_number - 1;
  if v_previous is null then
    return 0;
  end if;

  with matches as (
    select distinct on (cur.id) cur.id as flag_id, prev.id as from_id,
           prev.resolution_note, prev.resolved_by, prev.resolved_at
    from flags cur
    join flags prev
      on prev.version_id = v_previous
     and prev.status = 'dismissed'
     and prev.rule_id = cur.rule_id
     and prev.severity = cur.severity
     and prev.matched_text is not distinct from cur.matched_text
    where cur.version_id = p_version and cur.status = 'open'
    order by cur.id, prev.resolved_at
  )
  update flags f
  set status = 'dismissed',
      resolution_note = m.resolution_note,
      resolved_by = m.resolved_by,
      resolved_at = m.resolved_at,
      carried_from = m.from_id
  from matches m
  where f.id = m.flag_id;
  get diagnostics n = row_count;

  if n > 0 then
    insert into audit_events (asset_id, version_id, actor_id, action, metadata)
    values (v_asset, p_version, null, 'dismissals_carried',
            jsonb_build_object('count', n, 'from_version', v_number - 1));
  end if;
  return n;
end;
$$;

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

  perform carry_dismissals(v_version);

  return v_version;
end;
$$;

create or replace function record_llm_review(
  p_version uuid,
  p_succeeded boolean,
  p_flags jsonb,
  p_model text,
  p_error text
) returns void
language plpgsql
set search_path = public
as $$
declare
  v_asset uuid;
  v_status llm_status;
  v_count int := 0;
begin
  select asset_id, llm_status into v_asset, v_status from asset_versions where id = p_version for update;
  if v_asset is null then
    raise exception 'not_found: version % does not exist', p_version using errcode = 'P0001';
  end if;
  if v_status = 'completed' then
    return;  -- a retry raced a slow first attempt; keep the first result
  end if;

  if p_succeeded then
    insert into flags (version_id, rule_id, source, severity, matched_text, start_offset, end_offset, explanation, suggested_fix)
    select p_version, 'llm:' || f.category, 'llm', f.severity, f.matched_text, f.start_offset, f.end_offset,
           f.explanation, f.suggested_fix
    from jsonb_to_recordset(coalesce(p_flags, '[]'::jsonb)) as f(
      category text, severity flag_severity, matched_text text, start_offset int, end_offset int,
      explanation text, suggested_fix text
    );
    get diagnostics v_count = row_count;
  end if;

  update asset_versions
  set llm_status = case when p_succeeded then 'completed' else 'failed' end::llm_status,
      llm_completed_at = now()
  where id = p_version;

  insert into audit_events (asset_id, version_id, actor_id, action, metadata)
  values (v_asset, p_version, null,
          case when p_succeeded then 'ai_review_completed' else 'ai_review_failed' end,
          jsonb_build_object('model', p_model, 'llm_flags', v_count, 'error', p_error));

  if v_count > 0 then
    perform carry_dismissals(p_version);
  end if;
end;
$$;

revoke execute on function carry_dismissals(uuid) from public, anon, authenticated;
grant execute on function carry_dismissals(uuid) to service_role;
