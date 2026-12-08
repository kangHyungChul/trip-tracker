alter table private.catalog_place_reports add column linked_place_id uuid;

create function private.complete_new_catalog_place_report(p_report uuid, p_place uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare report private.catalog_place_reports;
begin
    perform private.require_catalog_admin();
    select * into report from private.catalog_place_reports where id = p_report and reason = 'new_place' for update;
    if not found then raise exception 'catalog_report_missing'; end if;
    if report.status = 'resolved' and report.linked_place_id = p_place then return; end if;
    if report.status <> 'open' then raise exception 'catalog_report_already_processed'; end if;
    perform from public.catalog_place_drafts where id = p_place and trashed_at is null for share;
    if not found then raise exception 'catalog_place_missing'; end if;
    update private.catalog_place_reports set linked_place_id = p_place, status = 'resolved',
        resolved_at = now(), resolved_by = auth.uid() where id = p_report;
end;
$$;
revoke all on function private.complete_new_catalog_place_report(uuid,uuid) from public, anon, authenticated;
grant execute on function private.complete_new_catalog_place_report(uuid,uuid) to authenticated;
create function public.complete_new_catalog_place_report(p_report uuid, p_place uuid)
returns void language sql security invoker set search_path = '' as $$
    select private.complete_new_catalog_place_report(p_report,p_place);
$$;
revoke all on function public.complete_new_catalog_place_report(uuid,uuid) from public, anon, authenticated;
grant execute on function public.complete_new_catalog_place_report(uuid,uuid) to authenticated;

do $$
declare
    definition text := pg_get_functiondef('private.admin_catalog_workspace(text,uuid,text,bigint)'::regprocedure);
    columns constant text := 'created_at, proposed_address, proposed_url';
begin
    if position(columns in definition) = 0 then raise exception 'Unexpected report inbox definition'; end if;
    execute replace(definition, columns, columns || ', linked_place_id');

    definition := pg_get_functiondef('private.read_scoped_catalog_tasks(text,uuid[],text,bigint)'::regprocedure);
    if position('select id,place_id,place_name,reason,note,status,created_at from private.catalog_place_reports' in definition) = 0 then
        raise exception 'Unexpected scoped report inbox definition';
    end if;
    definition := replace(definition,
        'select id,place_id,place_name,reason,note,status,created_at from private.catalog_place_reports',
        'select id,place_id,place_name,reason,note,status,created_at,proposed_address,proposed_url,linked_place_id from private.catalog_place_reports');
    execute replace(definition,
        'where place_id = any(p_places) and status = coalesce(p_status,''open'')',
        'where coalesce(place_id,linked_place_id) = any(p_places) and status = coalesce(p_status,''open'')');
end;
$$;
