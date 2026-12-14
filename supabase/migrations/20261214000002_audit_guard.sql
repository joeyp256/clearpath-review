-- audit_events is append-only: no row may ever be changed or removed.
-- TRUNCATE stays possible for the owner, and only reset_demo_data() uses it.

create function forbid_audit_mutation() returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'audit_events is append-only (% blocked)', tg_op
    using errcode = 'P0001';
end;
$$;

create trigger audit_events_append_only
  before update or delete on audit_events
  for each row execute function forbid_audit_mutation();
