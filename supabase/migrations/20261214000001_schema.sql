-- ClearPath Review: core schema.

create type role as enum ('marketer', 'reviewer');
create type product_type as enum ('personal_loan', 'credit_card', 'mortgage');
create type channel as enum ('email', 'social', 'landing_page', 'display', 'affiliate');
create type asset_status as enum ('submitted', 'in_review', 'changes_requested', 'approved');
create type flag_source as enum ('rule', 'llm');
create type flag_severity as enum ('blocker', 'warning', 'info');
create type flag_status as enum ('open', 'accepted', 'dismissed');
create type llm_status as enum ('pending', 'completed', 'failed');

create table users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  title text not null,
  role role not null
);

create table assets (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) > 0),
  product_type product_type not null,
  channel channel not null,
  partner_name text,
  launch_date date not null,
  status asset_status not null default 'submitted',
  assignee_id uuid references users(id),
  approved_version_id uuid,
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  constraint affiliate_requires_partner
    check (channel <> 'affiliate' or length(btrim(coalesce(partner_name, ''))) > 0),
  constraint approved_has_version
    check ((status = 'approved') = (approved_version_id is not null))
);

create table asset_versions (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references assets(id) on delete restrict,
  version_number int not null check (version_number >= 1),
  body text not null check (length(btrim(body)) > 0 and length(body) <= 5000),
  change_note text,
  submitted_by uuid not null references users(id),
  submitted_at timestamptz not null default now(),
  llm_status llm_status not null default 'pending',
  llm_completed_at timestamptz,
  unique (asset_id, version_number),
  unique (asset_id, id)
);

alter table assets
  add constraint assets_approved_version_fk
  foreign key (id, approved_version_id) references asset_versions (asset_id, id);

create table flags (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references asset_versions(id) on delete restrict,
  rule_id text not null,
  source flag_source not null,
  severity flag_severity not null,
  matched_text text,
  start_offset int,
  end_offset int,
  explanation text not null,
  suggested_fix text,
  status flag_status not null default 'open',
  resolution_note text,
  resolved_by uuid references users(id),
  resolved_at timestamptz,
  -- The LLM can only advise: only deterministic rules may create blockers.
  constraint llm_never_blocks check (source <> 'llm' or severity <> 'blocker'),
  constraint llm_rule_id_prefix check ((source = 'llm') = (rule_id like 'llm:%')),
  constraint offsets_paired check ((start_offset is null) = (end_offset is null)),
  constraint offsets_ordered check (start_offset is null or (start_offset >= 0 and end_offset > start_offset)),
  constraint dismissed_blocker_has_reason
    check (not (status = 'dismissed' and severity = 'blocker')
           or length(btrim(coalesce(resolution_note, ''))) > 0),
  constraint resolution_fields_match
    check ((status = 'open') = (resolved_by is null and resolved_at is null))
);

create table comments (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references assets(id) on delete restrict,
  version_id uuid,
  author_id uuid not null references users(id),
  body text not null check (length(btrim(body)) > 0),
  created_at timestamptz not null default now(),
  foreign key (asset_id, version_id) references asset_versions (asset_id, id)
);

create table audit_events (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null references assets(id) on delete restrict,
  version_id uuid,
  actor_id uuid references users(id),       -- null = system (pre-screen)
  action text not null,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  foreign key (asset_id, version_id) references asset_versions (asset_id, id)
);

create index asset_versions_asset_idx on asset_versions (asset_id, version_number desc);
create index flags_version_idx on flags (version_id);
create index comments_asset_idx on comments (asset_id, created_at);
create index audit_events_asset_idx on audit_events (asset_id, created_at);
