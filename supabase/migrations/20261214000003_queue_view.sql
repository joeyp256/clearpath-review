-- One row per asset with its latest version and the flag counts that drive
-- queue sorting. "Unresolved" blockers are open or accepted: only a dismissal
-- (with a reason) clears a blocker.

create view asset_queue with (security_invoker = true) as
select
  a.id,
  a.title,
  a.product_type,
  a.channel,
  a.partner_name,
  a.launch_date,
  a.status,
  a.assignee_id,
  assignee.name as assignee_name,
  a.created_by,
  creator.name as created_by_name,
  a.created_at,
  a.approved_version_id,
  v.id as latest_version_id,
  v.version_number as latest_version_number,
  v.submitted_at as latest_submitted_at,
  v.llm_status,
  coalesce(f.unresolved_blockers, 0)::int as unresolved_blockers,
  coalesce(f.open_flags, 0)::int as open_flags
from assets a
join lateral (
  select id, version_number, submitted_at, llm_status
  from asset_versions
  where asset_id = a.id
  order by version_number desc
  limit 1
) v on true
left join lateral (
  select
    count(*) filter (where severity = 'blocker' and status <> 'dismissed') as unresolved_blockers,
    count(*) filter (where status = 'open') as open_flags
  from flags
  where version_id = v.id
) f on true
join users creator on creator.id = a.created_by
left join users assignee on assignee.id = a.assignee_id;
