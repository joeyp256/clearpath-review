-- Comments on a selected passage of the copy. The quote is cut from the stored
-- version body on the server, so it always matches the text it points at.

alter table comments
  add column quote text,
  add column start_offset integer,
  add column end_offset integer,
  add constraint comments_anchor check (
    (quote is null and start_offset is null and end_offset is null)
    or (
      version_id is not null
      and length(quote) > 0
      and start_offset >= 0
      and end_offset > start_offset
    )
  );

drop function add_comment(uuid, uuid, uuid, text);

-- Anyone can comment. A comment may point at a passage of one version.
create function add_comment(
  p_actor uuid,
  p_asset uuid,
  p_version uuid,
  p_body text,
  p_quote text default null,
  p_start integer default null,
  p_end integer default null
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

  insert into comments (asset_id, version_id, author_id, body, quote, start_offset, end_offset)
  values (p_asset, p_version, p_actor, btrim(p_body), p_quote, p_start, p_end)
  returning id into v_comment;

  insert into audit_events (asset_id, version_id, actor_id, action, metadata)
  values (
    p_asset, p_version, p_actor, 'commented',
    jsonb_build_object('comment_id', v_comment) || coalesce(jsonb_build_object('quote', p_quote), '{}'::jsonb)
  );

  return v_comment;
end;
$$;

revoke execute on function add_comment(uuid, uuid, uuid, text, text, integer, integer) from public, anon, authenticated;
grant execute on function add_comment(uuid, uuid, uuid, text, text, integer, integer) to service_role;
