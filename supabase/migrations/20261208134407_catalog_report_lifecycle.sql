create extension if not exists pg_cron;

create index catalog_reports_open_created_idx on private.catalog_place_reports (created_at) where status = 'open';
create index catalog_reports_status_created_idx on private.catalog_place_reports (status, created_at desc, id);

create function private.guard_expired_catalog_report()
returns trigger language plpgsql set search_path = '' as $$
begin
    if old.status = 'open' and new.status <> 'open'
        and old.created_at + interval '168 hours' <= clock_timestamp()
        and not (new.status = 'dismissed' and new.resolved_by is null
            and new.resolved_at is not distinct from old.created_at + interval '168 hours') then
        raise exception 'catalog_report_already_processed';
    end if;
    return new;
end;
$$;
revoke all on function private.guard_expired_catalog_report() from public, anon, authenticated;

create trigger guard_expired_catalog_report
before update of status on private.catalog_place_reports
for each row execute function private.guard_expired_catalog_report();

-- 04:00 KST. The inbox uses the deadline directly between runs.
select cron.schedule('catalog-report-auto-dismiss', '0 19 * * *', $job$
    update private.catalog_place_reports
    set status = 'dismissed', resolved_by = null, resolved_at = created_at + interval '168 hours'
    where status = 'open' and created_at <= now() - interval '168 hours'
$job$);

create function private.list_catalog_report_page(p_status text, p_page integer, p_places uuid[])
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
    perform private.require_catalog_admin();
    if p_status is null or p_status not in ('open', 'resolved', 'dismissed') or p_page is null or p_page < 1 then
        raise exception 'invalid_catalog_admin_action';
    end if;
    return (
        select coalesce(jsonb_agg(to_jsonb(report_row) order by report_row.created_at desc, report_row.id), '[]'::jsonb)
        from (
            select id, place_id, place_name, reason, note, effective.status, created_at, effective.resolved_at,
                proposed_address, proposed_url, proposed_lat, proposed_lng, linked_place_id,
                (effective.status = 'dismissed' and resolved_by is null and effective.resolved_at is not null) as automatically_dismissed
            from private.catalog_place_reports report
            cross join lateral (
                select report.status = 'open' and report.created_at <= statement_timestamp() - interval '168 hours' as expired
            ) deadline
            cross join lateral (
                select case when deadline.expired then 'dismissed' else report.status end as status,
                    case when deadline.expired then report.created_at + interval '168 hours' else report.resolved_at end as resolved_at
            ) effective
            where effective.status = p_status
                and (p_places is null or coalesce(place_id, linked_place_id) = any(p_places))
                and (p_status = 'open' or coalesce(effective.resolved_at, created_at) > statement_timestamp() - interval '720 hours')
            order by created_at desc, id
            limit 21 offset (p_page::bigint - 1) * 20
        ) report_row
    );
end;
$$;
revoke all on function private.list_catalog_report_page(text,integer,uuid[]) from public, anon, authenticated;
grant execute on function private.list_catalog_report_page(text,integer,uuid[]) to authenticated;

create function public.list_catalog_report_page(p_status text, p_page integer, p_places uuid[] default null)
returns jsonb language sql security invoker set search_path = '' as $$
    select private.list_catalog_report_page(p_status, p_page, p_places);
$$;
revoke all on function public.list_catalog_report_page(text,integer,uuid[]) from public, anon, authenticated;
grant execute on function public.list_catalog_report_page(text,integer,uuid[]) to authenticated;
