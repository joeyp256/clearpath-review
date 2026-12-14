-- No auth: the server is the only client, using the secret (service_role) key.
--
-- Browser-facing roles (anon = publishable key, authenticated): RLS on with no
-- policies and no grants at all, so the publishable key can read and change
-- nothing.
--
-- service_role: only what the app needs. No DELETE or TRUNCATE anywhere, and
-- no UPDATE on audit_events or comments, so the append-only audit log is
-- enforced by privileges as well as by the trigger.

alter table users enable row level security;
alter table assets enable row level security;
alter table asset_versions enable row level security;
alter table flags enable row level security;
alter table comments enable row level security;
alter table audit_events enable row level security;

revoke all on all tables in schema public from anon, authenticated, service_role;
revoke all on all sequences in schema public from anon, authenticated, service_role;
revoke execute on all functions in schema public from public, anon, authenticated, service_role;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant usage on schema public to service_role;
grant select, insert on all tables in schema public to service_role;
grant update on assets, asset_versions, flags to service_role;

grant execute on function
  submit_asset(uuid, text, product_type, channel, text, date, text, jsonb, text),
  resubmit_asset(uuid, uuid, text, text, jsonb, text),
  assign_to_me(uuid, uuid),
  resolve_flag(uuid, uuid, flag_status, text),
  request_changes(uuid, uuid, uuid, text),
  approve_asset(uuid, uuid, uuid),
  add_comment(uuid, uuid, uuid, text),
  restart_llm_review(uuid),
  record_llm_review(uuid, boolean, jsonb, text, text),
  reset_demo_data(),
  -- helpers called from the functions above (they run as the caller)
  require_role(uuid, role),
  lock_asset(uuid),
  latest_version_id(uuid),
  insert_rule_flags(uuid, jsonb),
  forbid_audit_mutation()
to service_role;
