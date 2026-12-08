create function private.read_scoped_catalog_tasks(p_action text, p_places uuid[], p_status text, p_cursor bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
    perform private.require_catalog_admin();
    case p_action
    when 'summary' then
        return jsonb_build_object(
            'reports', (select count(*) from private.catalog_place_reports where status = 'open' and place_id = any(p_places)),
            'history', (select count(*) from private.catalog_import_history where undone_at is null and place_id = any(p_places)),
            'failures', (select count(*) from private.catalog_import_failures where place_id = any(p_places)));
    when 'reports' then
        select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id), '[]') into result from (
            select id,place_id,place_name,reason,note,status,created_at from private.catalog_place_reports
            where place_id = any(p_places) and status = coalesce(p_status,'open')
            order by created_at desc,id limit 100
        ) x;
    when 'history' then
        select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc), '[]') into result from (
            select h.id,h.batch_id,h.place_id,coalesce(d.name,h.after_fields->>'name',h.place_id::text) as place_name,
                u.email as actor,h.created_at,h.before_fields,h.after_fields,h.undone_at
            from private.catalog_import_history h left join public.catalog_place_drafts d on d.id=h.place_id
            left join auth.users u on u.id=h.actor_id
            where h.place_id = any(p_places) and (p_cursor is null or h.id < p_cursor)
            order by h.id desc limit 50
        ) x;
    when 'failures' then
        select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]') into result from (
            select f.place_id,coalesce(d.name,f.place_id::text) as place_name,f.reason,f.created_at
            from private.catalog_import_failures f left join public.catalog_place_drafts d on d.id=f.place_id
            where f.place_id = any(p_places)
            order by f.created_at desc limit 50
        ) x;
    else raise exception 'invalid_catalog_admin_action';
    end case;
    return result;
end;
$$;
revoke all on function private.read_scoped_catalog_tasks(text,uuid[],text,bigint) from public, anon, authenticated;
grant execute on function private.read_scoped_catalog_tasks(text,uuid[],text,bigint) to authenticated;

create function public.read_scoped_catalog_tasks(p_action text, p_places uuid[], p_status text default null, p_cursor bigint default null)
returns jsonb language sql security invoker set search_path = '' as $$
    select private.read_scoped_catalog_tasks(p_action,p_places,p_status,p_cursor);
$$;
revoke all on function public.read_scoped_catalog_tasks(text,uuid[],text,bigint) from public, anon, authenticated;
grant execute on function public.read_scoped_catalog_tasks(text,uuid[],text,bigint) to authenticated;
