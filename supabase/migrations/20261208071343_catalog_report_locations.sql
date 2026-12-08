alter table private.catalog_place_reports
    add column proposed_lat double precision,
    add column proposed_lng double precision,
    add constraint catalog_place_reports_valid_point check (
        (proposed_lat is null and proposed_lng is null)
        or (proposed_lat is not null and proposed_lng is not null
            and proposed_lat between -90 and 90 and proposed_lng between -180 and 180)
    ),
    drop constraint catalog_place_reports_reason_check,
    add constraint catalog_place_reports_reason_check check (
        (reason in ('location','closed','hours','other') and place_id is not null)
        or (reason = 'new_place' and place_id is null and (proposed_address <> '' or proposed_url <> '' or proposed_lat is not null))
    );

drop index private.catalog_new_place_reports_one_open_idx;
create unique index catalog_new_place_reports_one_open_idx on private.catalog_place_reports
    (reporter_id, md5(lower(place_name) || chr(31) || lower(proposed_address) || chr(31) || proposed_url),
        proposed_lat, proposed_lng) nulls not distinct
    where status = 'open' and reason = 'new_place';

create function private.submit_map_catalog_report(p_place uuid,p_name text,p_address text,p_url text,p_note text,
    p_lat double precision,p_lng double precision)
returns void language plpgsql security definer set search_path = '' as $$
declare
    place_name_input text := btrim(coalesce(p_name,''));
    address_input text := btrim(coalesce(p_address,''));
    url_input text := btrim(coalesce(p_url,''));
begin
    if auth.uid() is null then raise exception 'catalog_sign_in_required'; end if;
    if p_place is not null then
        select name into place_name_input from public.catalog_places where id = p_place;
        if not found then raise exception 'catalog_place_missing'; end if;
    elsif char_length(place_name_input) not between 1 and 250 or (address_input = '' and url_input = '' and p_lat is null) then
        raise exception 'catalog_new_place_details_required';
    end if;
    insert into private.catalog_place_reports (place_id,place_name,reporter_id,reason,note,proposed_address,proposed_url,proposed_lat,proposed_lng)
    values (p_place,place_name_input,auth.uid(),case when p_place is null then 'new_place' else 'location' end,
        btrim(coalesce(p_note,'')),address_input,url_input,p_lat,p_lng)
    on conflict do nothing;
end;
$$;
revoke all on function private.submit_map_catalog_report(uuid,text,text,text,text,double precision,double precision) from public, anon, authenticated;
grant execute on function private.submit_map_catalog_report(uuid,text,text,text,text,double precision,double precision) to authenticated;

create function public.submit_new_catalog_place_report(p_name text,p_address text,p_url text,p_note text,
    p_lat double precision,p_lng double precision)
returns void language sql security invoker set search_path = '' as $$
    select private.submit_map_catalog_report(null,p_name,p_address,p_url,p_note,p_lat,p_lng);
$$;
create function public.submit_catalog_location_report(p_place uuid,p_address text,p_url text,p_note text,
    p_lat double precision,p_lng double precision)
returns void language sql security invoker set search_path = '' as $$
    select private.submit_map_catalog_report(p_place,null,p_address,p_url,p_note,p_lat,p_lng);
$$;
revoke all on function public.submit_new_catalog_place_report(text,text,text,text,double precision,double precision),
    public.submit_catalog_location_report(uuid,text,text,text,double precision,double precision) from public, anon, authenticated;
grant execute on function public.submit_new_catalog_place_report(text,text,text,text,double precision,double precision),
    public.submit_catalog_location_report(uuid,text,text,text,double precision,double precision) to authenticated;

do $$
declare
    target regprocedure;
    definition text;
    columns constant text := 'proposed_address,proposed_url,linked_place_id';
    spaced_columns constant text := 'proposed_address, proposed_url, linked_place_id';
begin
    foreach target in array array[
        'private.admin_catalog_workspace(text,uuid,text,bigint)'::regprocedure,
        'private.read_scoped_catalog_tasks(text,uuid[],text,bigint)'::regprocedure
    ] loop
        definition := pg_get_functiondef(target);
        if position(columns in definition) + position(spaced_columns in definition) = 0 then
            raise exception 'Unexpected catalog report inbox definition';
        end if;
        execute replace(replace(definition,columns,columns || ',proposed_lat,proposed_lng'),
            spaced_columns,spaced_columns || ', proposed_lat, proposed_lng');
    end loop;
end;
$$;
