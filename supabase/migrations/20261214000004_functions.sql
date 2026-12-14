-- State changes. Each function checks its preconditions, changes state and
-- writes its audit event in one transaction, locking the asset row first so
-- concurrent actions (approve vs. resubmit) are serialized.
--
-- Errors are raised with errcode P0001 and a message prefixed with a stable
-- code ("not_latest_version: ...") that the app maps to user-facing copy.
--
-- p_flags is the rules engine's output (computed in TypeScript, lib/rules.ts):
-- [{ rule_id, severity, matched_text, start_offset, end_offset, explanation, suggested_fix }]

create function require_role(p_user uuid, p_role role) returns void
language plpgsql stable
set search_path = public
as $$
begin
  if not exists (select 1 from users where id = p_user and role = p_role) then
    raise exception 'forbidden: this action requires the % role', p_role using errcode = 'P0001';
  end if;
end;
$$;

create function lock_asset(p_asset uuid) returns assets
language plpgsql
set search_path = public
as $$
declare
  a assets;
begin
  select * into a from assets where id = p_asset for update;
  if not found then
    raise exception 'not_found: asset % does not exist', p_asset using errcode = 'P0001';
  end if;
  return a;
end;
$$;

create function latest_version_id(p_asset uuid) returns uuid
language sql stable
set search_path = public
as $$
  select id from asset_versions where asset_id = p_asset order by version_number desc limit 1;
$$;

create function insert_rule_flags(p_version uuid, p_flags jsonb) returns int
language plpgsql
set search_path = public
as $$
declare
  n int;
begin
  insert into flags (version_id, rule_id, source, severity, matched_text, start_offset, end_offset, explanation, suggested_fix)
  select p_version, f.rule_id, 'rule', f.severity, f.matched_text, f.start_offset, f.end_offset, f.explanation, f.suggested_fix
  from jsonb_to_recordset(coalesce(p_flags, '[]'::jsonb)) as f(
    rule_id text, severity flag_severity, matched_text text, start_offset int, end_offset int,
    explanation text, suggested_fix text
  );
  get diagnostics n = row_count;
  return n;
end;
$$;

-- A marketer submits a new asset. Creates v1, saves the rule flags and logs
-- "submitted" + "prescreen_completed" (the system is the actor of the latter).
create function submit_asset(
  p_actor uuid,
  p_title text,
  p_product product_type,
  p_channel channel,
  p_partner text,
  p_launch_date date,
  p_body text,
  p_flags jsonb,
  p_rules_version text
) returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_asset uuid;
  v_version uuid;
  v_count int;
begin
  perform require_role(p_actor, 'marketer');

  insert into assets (title, product_type, channel, partner_name, launch_date, created_by)
  values (btrim(p_title), p_product, p_channel, nullif(btrim(p_partner), ''), p_launch_date, p_actor)
  returning id into v_asset;

  insert into asset_versions (asset_id, version_number, body, submitted_by)
  values (v_asset, 1, p_body, p_actor)
  returning id into v_version;

  v_count := insert_rule_flags(v_version, p_flags);

  insert into audit_events (asset_id, version_id, actor_id, action, metadata)
  values
    (v_asset, v_version, p_actor, 'submitted', jsonb_build_object('version_number', 1)),
    (v_asset, v_version, null, 'prescreen_completed',
     jsonb_build_object('rules_version', p_rules_version, 'rule_flags', v_count));

  return v_asset;
end;
$$;

-- A marketer resubmits after changes were requested. Creates the next version
-- and goes back to review (in_review if someone is assigned, else submitted).
create function resubmit_asset(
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

-- A reviewer takes the asset.
create function assign_to_me(p_actor uuid, p_asset uuid) returns void
language plpgsql
set search_path = public
as $$
declare
  a assets;
begin
  perform require_role(p_actor, 'reviewer');
  a := lock_asset(p_asset);
  if a.status not in ('submitted', 'in_review') then
    raise exception 'invalid_status: only assets awaiting review can be assigned (status is %)', a.status
      using errcode = 'P0001';
  end if;
  if a.assignee_id = p_actor then
    return;
  end if;

  update assets set assignee_id = p_actor, status = 'in_review' where id = p_asset;

  insert into audit_events (asset_id, version_id, actor_id, action, metadata)
  values (p_asset, latest_version_id(p_asset), p_actor, 'assigned',
          jsonb_build_object('previous_assignee_id', a.assignee_id));
end;
$$;

-- A reviewer accepts ("real problem, needs a change") or dismisses a flag.
-- Dismissing a blocker requires a reason. Only flags on the latest version of
-- an asset still under review can be resolved.
create function resolve_flag(
  p_actor uuid,
  p_flag uuid,
  p_decision flag_status,
  p_note text
) returns void
language plpgsql
set search_path = public
as $$
declare
  f flags;
  a assets;
  v_asset uuid;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  perform require_role(p_actor, 'reviewer');
  if p_decision not in ('accepted', 'dismissed') then
    raise exception 'invalid_decision: a flag can only be accepted or dismissed' using errcode = 'P0001';
  end if;

  select asset_id into v_asset
  from asset_versions v join flags fl on fl.version_id = v.id
  where fl.id = p_flag;
  if v_asset is null then
    raise exception 'not_found: flag % does not exist', p_flag using errcode = 'P0001';
  end if;

  a := lock_asset(v_asset);
  select * into f from flags where id = p_flag for update;

  if f.version_id <> latest_version_id(v_asset) then
    raise exception 'not_latest_version: this flag belongs to an older version' using errcode = 'P0001';
  end if;
  if a.status not in ('submitted', 'in_review') then
    raise exception 'invalid_status: flags can only be resolved while the asset is awaiting review (status is %)', a.status
      using errcode = 'P0001';
  end if;
  if f.status <> 'open' then
    raise exception 'already_resolved: this flag was already %', f.status using errcode = 'P0001';
  end if;
  if p_decision = 'dismissed' and f.severity = 'blocker' and v_note is null then
    raise exception 'missing_reason: dismissing a blocker requires a written reason' using errcode = 'P0001';
  end if;

  update flags
  set status = p_decision, resolution_note = v_note, resolved_by = p_actor, resolved_at = now()
  where id = p_flag;

  insert into audit_events (asset_id, version_id, actor_id, action, metadata)
  values (v_asset, f.version_id, p_actor,
          case p_decision when 'accepted' then 'flag_accepted' else 'flag_dismissed' end,
          jsonb_build_object('flag_id', f.id, 'rule_id', f.rule_id, 'severity', f.severity,
                             'source', f.source, 'reason', v_note));
end;
$$;

-- A reviewer sends the asset back. The comment is required and goes to the thread.
create function request_changes(
  p_actor uuid,
  p_asset uuid,
  p_version uuid,
  p_comment text
) returns void
language plpgsql
set search_path = public
as $$
declare
  a assets;
  v_comment uuid;
begin
  perform require_role(p_actor, 'reviewer');
  a := lock_asset(p_asset);
  if p_version is distinct from latest_version_id(p_asset) then
    raise exception 'not_latest_version: a newer version was submitted; reload to review it' using errcode = 'P0001';
  end if;
  if a.status not in ('submitted', 'in_review') then
    raise exception 'invalid_status: changes can only be requested while the asset is awaiting review (status is %)', a.status
      using errcode = 'P0001';
  end if;
  if length(btrim(coalesce(p_comment, ''))) = 0 then
    raise exception 'missing_comment: explain what needs to change' using errcode = 'P0001';
  end if;

  insert into comments (asset_id, version_id, author_id, body)
  values (p_asset, p_version, p_actor, btrim(p_comment))
  returning id into v_comment;

  update assets set status = 'changes_requested' where id = p_asset;

  insert into audit_events (asset_id, version_id, actor_id, action, metadata)
  values (p_asset, p_version, p_actor, 'changes_requested',
          jsonb_build_object('comment_id', v_comment,
                             'version_number', (select version_number from asset_versions where id = p_version)));
end;
$$;

-- A reviewer approves the exact version they were looking at. Fails if a newer
-- version exists or if any blocker on it is still open or accepted.
create function approve_asset(
  p_actor uuid,
  p_asset uuid,
  p_version uuid
) returns void
language plpgsql
set search_path = public
as $$
declare
  a assets;
  v_blockers int;
  v_number int;
begin
  perform require_role(p_actor, 'reviewer');
  a := lock_asset(p_asset);
  if p_version is distinct from latest_version_id(p_asset) then
    raise exception 'not_latest_version: a newer version was submitted; reload to review it' using errcode = 'P0001';
  end if;
  if a.status not in ('submitted', 'in_review') then
    raise exception 'invalid_status: only assets awaiting review can be approved (status is %)', a.status
      using errcode = 'P0001';
  end if;

  select count(*) into v_blockers
  from flags
  where version_id = p_version and severity = 'blocker' and status <> 'dismissed';
  if v_blockers > 0 then
    raise exception 'unresolved_blockers: % blocker(s) must be dismissed with a reason before approval', v_blockers
      using errcode = 'P0001';
  end if;

  select version_number into v_number from asset_versions where id = p_version;

  update assets set status = 'approved', approved_version_id = p_version where id = p_asset;

  insert into audit_events (asset_id, version_id, actor_id, action, metadata)
  values (p_asset, p_version, p_actor, 'approved', jsonb_build_object('version_number', v_number));
end;
$$;

-- Anyone can comment.
create function add_comment(
  p_actor uuid,
  p_asset uuid,
  p_version uuid,
  p_body text
) returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_comment uuid;
begin
  if not exists (select 1 from users where id = p_actor) then
    raise exception 'forbidden: unknown user' using errcode = 'P0001';
  end if;
  perform lock_asset(p_asset);
  if length(btrim(coalesce(p_body, ''))) = 0 then
    raise exception 'missing_comment: a comment cannot be empty' using errcode = 'P0001';
  end if;

  insert into comments (asset_id, version_id, author_id, body)
  values (p_asset, p_version, p_actor, btrim(p_body))
  returning id into v_comment;

  insert into audit_events (asset_id, version_id, actor_id, action, metadata)
  values (p_asset, p_version, p_actor, 'commented', jsonb_build_object('comment_id', v_comment));

  return v_comment;
end;
$$;

-- Marks an LLM review as started again (Retry AI review).
create function restart_llm_review(p_version uuid) returns void
language plpgsql
set search_path = public
as $$
begin
  update asset_versions set llm_status = 'pending', llm_completed_at = null
  where id = p_version and llm_status <> 'completed';
  if not found then
    raise exception 'invalid_status: AI review already completed for this version' using errcode = 'P0001';
  end if;
end;
$$;

-- Saves the LLM review result. The LLM can only add flags (capped at warning by
-- the llm_never_blocks constraint); it never touches status or rule flags.
-- p_flags: [{ category, severity, matched_text, start_offset, end_offset, explanation, suggested_fix }]
create function record_llm_review(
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
end;
$$;

-- Wipes all demo data (the seed script's reset). TRUNCATE bypasses the
-- row-level append-only trigger by design, and this is its only caller. It runs
-- as the owner (security definer) so the app role never holds TRUNCATE itself.
create function reset_demo_data() returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  truncate audit_events, comments, flags, asset_versions, assets, users;
end;
$$;
