alter table private.catalog_place_reports
    alter column place_id drop not null,
    add column proposed_address text not null default '' check (char_length(proposed_address) <= 500),
    add column proposed_url text not null default '' check (char_length(proposed_url) <= 2000 and (proposed_url = '' or proposed_url ~* '^https?://[^[:space:]]+$')),
    drop constraint catalog_place_reports_reason_check,
    add constraint catalog_place_reports_reason_check check (
        (reason in ('location','closed','hours','other') and place_id is not null)
        or (reason = 'new_place' and place_id is null and (proposed_address <> '' or proposed_url <> ''))
    );

create unique index catalog_new_place_reports_one_open_idx on private.catalog_place_reports
    (reporter_id, md5(lower(place_name) || chr(31) || lower(proposed_address) || chr(31) || proposed_url))
    where status = 'open' and reason = 'new_place';

create function private.submit_new_catalog_place_report(p_name text, p_address text, p_url text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
    place_name_input text := btrim(coalesce(p_name,''));
    address_input text := btrim(coalesce(p_address,''));
    url_input text := btrim(coalesce(p_url,''));
begin
    if auth.uid() is null then raise exception 'catalog_sign_in_required'; end if;
    if char_length(place_name_input) not between 1 and 250 or (address_input = '' and url_input = '') then
        raise exception 'catalog_new_place_details_required';
    end if;
    insert into private.catalog_place_reports (place_name,reporter_id,reason,note,proposed_address,proposed_url)
    values (place_name_input,auth.uid(),'new_place',btrim(coalesce(p_note,'')),address_input,url_input)
    on conflict do nothing;
end;
$$;
revoke all on function private.submit_new_catalog_place_report(text,text,text,text) from public, anon, authenticated;
grant execute on function private.submit_new_catalog_place_report(text,text,text,text) to authenticated;
create function public.submit_new_catalog_place_report(p_name text,p_address text,p_url text,p_note text)
returns void language sql security invoker set search_path = '' as $$
    select private.submit_new_catalog_place_report(p_name,p_address,p_url,p_note);
$$;
revoke all on function public.submit_new_catalog_place_report(text,text,text,text) from public, anon, authenticated;
grant execute on function public.submit_new_catalog_place_report(text,text,text,text) to authenticated;

-- Include the proposal fields in the existing administrator inbox.
do $$
declare
    target regprocedure := 'private.admin_catalog_workspace(text,uuid,text,bigint)'::regprocedure;
    definition text := pg_get_functiondef(target);
    columns constant text := 'id, place_id, place_name, reason, note, status, created_at';
begin
    if position(columns in definition) = 0 then raise exception 'Unexpected report inbox definition'; end if;
    execute replace(definition, columns, columns || ', proposed_address, proposed_url');
end;
$$;
