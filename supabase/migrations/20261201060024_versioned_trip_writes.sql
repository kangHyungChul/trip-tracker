-- A v2 save opts a row into protection from older clients that drop unknown fields.
-- Keep the old RPC available for rows that have never been saved by a v2 client.
alter table public.trips
    add column write_protocol smallint not null default 1;

alter function public.save_trip(text, jsonb, integer) rename to save_trip_payload;
revoke all on function public.save_trip_payload(text, jsonb, integer) from public, anon, authenticated;

create function public.save_trip(p_id text, p_payload jsonb, p_expected_revision integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    current_protocol smallint;
begin
    select write_protocol into current_protocol
    from public.trips where id = p_id
    for update;

    if current_protocol >= 2 then
        raise exception 'client_upgrade_required';
    end if;

    return public.save_trip_payload(p_id, p_payload, p_expected_revision);
end;
$$;

create function public.save_trip_v2(p_id text, p_payload jsonb, p_expected_revision integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    saved_revision integer;
begin
    saved_revision := public.save_trip_payload(p_id, p_payload, p_expected_revision);
    update public.trips set write_protocol = 2 where id = p_id;
    return saved_revision;
end;
$$;

revoke all on function public.save_trip(text, jsonb, integer), public.save_trip_v2(text, jsonb, integer) from public;
grant execute on function public.save_trip(text, jsonb, integer), public.save_trip_v2(text, jsonb, integer) to anon, authenticated;
