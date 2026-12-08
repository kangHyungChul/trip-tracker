alter table public.catalog_place_drafts add column trashed_at timestamptz;

create table private.catalog_place_trash (
    place_id uuid primary key references public.catalog_place_drafts(id) on delete cascade,
    published_snapshot jsonb
);
create table private.catalog_place_tombstones (place_id uuid primary key);

-- Returning only identifiers lets the same matching rules drive impact counts and conversion.
create function private.catalog_trip_items(payload jsonb, place_id uuid)
returns table (kind text, item_id text)
language sql immutable set search_path = '' as $$
    with candidates as (
        select c->>'id' as id
        from jsonb_array_elements(coalesce(nullif(payload->'candidates', 'null'), '[]')) c
        where c->'catalogDetached' is distinct from 'true'::jsonb
          and coalesce(nullif(c->>'catalogPlaceId', ''), regexp_replace(c->>'id', '^catalog-', '')) = place_id::text
          and (c ? 'catalogPlaceId' or c->>'id' = 'catalog-' || place_id::text)
    )
    select 'candidate', id from candidates
    union all
    select 'stop', s->>'id'
    from jsonb_array_elements(coalesce(payload->'days', '[]')) d
    cross join lateral jsonb_array_elements(coalesce(d->'stops', '[]')) s
    where s->'catalogDetached' is distinct from 'true'::jsonb
      and (s->>'catalogPlaceId' = place_id::text or (
        nullif(s->>'catalogPlaceId', '') is null and (
           s->>'sourceCandidateId' = 'catalog-' || place_id::text
           or s->>'sourceCandidateId' in (select id from candidates)
        )
      ));
$$;

create function private.detach_catalog_trip_place(payload jsonb, place_id uuid)
returns jsonb
language sql immutable set search_path = '' as $$
    with affected as materialized (select * from private.catalog_trip_items(payload, place_id)),
    candidates as (
        select jsonb_agg(case when c->>'id' in (select item_id from affected where kind = 'candidate')
            then (c - 'catalogPlaceId' - 'catalogIcon' - 'catalogIconColor')
                || jsonb_build_object('catalogDetached', true)
                || jsonb_strip_nulls(jsonb_build_object('category', c->'catalogIcon', 'iconColor', c->'catalogIconColor'))
            else c end order by ord) as items
        from jsonb_array_elements(coalesce(nullif(payload->'candidates', 'null'), '[]')) with ordinality as source(c, ord)
    ),
    days as (
        select jsonb_agg(jsonb_set(d, '{stops}', coalesce((
            select jsonb_agg(case when s->>'id' in (select item_id from affected where kind = 'stop')
                then (s - 'catalogPlaceId' - 'catalogIcon' - 'catalogIconColor')
                    || jsonb_build_object('catalogDetached', true)
                    || jsonb_strip_nulls(jsonb_build_object('icon', s->'catalogIcon', 'iconColor', s->'catalogIconColor'))
                else s end order by stop_ord)
            from jsonb_array_elements(coalesce(d->'stops', '[]')) with ordinality as stops(s, stop_ord)
        ), '[]')) order by day_ord) as items
        from jsonb_array_elements(coalesce(payload->'days', '[]')) with ordinality as source(d, day_ord)
    )
    select case when not exists (select 1 from affected) then payload else
        jsonb_set(payload, '{days}', coalesce(days.items, '[]'))
        || case when payload ? 'candidates' then jsonb_build_object('candidates', coalesce(candidates.items, '[]'))
                else '{}'::jsonb end end
    from candidates cross join days;
$$;

-- Older tabs and restored backups can carry a removed catalog ID.
create function private.detach_purged_catalog_places()
returns trigger language plpgsql security definer set search_path = '' as $$
declare removed_id uuid;
begin
    for removed_id in select place_id from private.catalog_place_tombstones loop
        new.payload := private.detach_catalog_trip_place(new.payload, removed_id);
    end loop;
    return new;
end;
$$;
create trigger trips_detach_purged_catalog_places
before insert or update of payload on public.trips
for each row execute function private.detach_purged_catalog_places();

create function private.reject_trashed_catalog_publication()
returns trigger language plpgsql security definer set search_path = '' as $$
declare discarded timestamptz;
begin
    select trashed_at into discarded from public.catalog_place_drafts where id = new.id for share;
    if not found or discarded is not null then raise exception 'catalog_place_unavailable'; end if;
    return new;
end;
$$;
create trigger catalog_places_reject_trashed
before insert or update on public.catalog_places
for each row execute function private.reject_trashed_catalog_publication();

create function private.catalog_place_usage(p_id uuid)
returns jsonb language sql stable set search_path = '' as $$
    select jsonb_build_object(
        'trips', count(distinct t.id),
        'stops', count(*) filter (where items.kind = 'stop'),
        'candidates', count(*) filter (where items.kind = 'candidate'),
        'bookmarks', (select count(*) from public.saved_catalog_places where place_id = p_id)
    )
    from public.trips t cross join lateral private.catalog_trip_items(t.payload, p_id) items;
$$;

create function private.manage_catalog_place_trash(p_id uuid, p_action text, p_expected jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    discarded timestamptz;
    snapshot jsonb;
    usage jsonb;
begin
    if not exists (select 1 from public.member_roles where user_id = (select auth.uid()) and role = 'admin') then
        raise exception 'catalog_admin_required';
    end if;

    if p_action = 'impact' then
        if not exists (select 1 from public.catalog_place_drafts where id = p_id) then raise exception 'catalog_place_missing'; end if;
        return private.catalog_place_usage(p_id);
    end if;

    select trashed_at into discarded from public.catalog_place_drafts where id = p_id for update;
    if not found then raise exception 'catalog_place_missing'; end if;

    case p_action
    when 'trash' then
        if discarded is not null then return '{}'::jsonb; end if;
        select to_jsonb(p) into snapshot from public.catalog_places p where p.id = p_id;
        insert into private.catalog_place_trash values (p_id, snapshot);
        update public.catalog_place_drafts set trashed_at = now() where id = p_id;
        delete from public.catalog_places where id = p_id;
    when 'restore' then
        if discarded is null then raise exception 'catalog_place_not_trashed'; end if;
        select published_snapshot into snapshot from private.catalog_place_trash where place_id = p_id;
        update public.catalog_place_drafts set trashed_at = null where id = p_id;
        if snapshot is not null then
            insert into public.catalog_places select * from jsonb_populate_record(null::public.catalog_places, snapshot);
        end if;
        delete from private.catalog_place_trash where place_id = p_id;
    when 'purge' then
        if discarded is null then raise exception 'catalog_place_not_trashed'; end if;
        lock table public.trips in share row exclusive mode;
        usage := private.catalog_place_usage(p_id);
        if usage is distinct from p_expected then raise exception 'catalog_place_usage_changed'; end if;
        insert into private.catalog_place_tombstones values (p_id) on conflict do nothing;
        update public.trips t
            set payload = private.detach_catalog_trip_place(t.payload, p_id), revision = revision + 1, updated_at = now()
            where exists (select 1 from private.catalog_trip_items(t.payload, p_id));
        delete from public.catalog_place_drafts where id = p_id;
        return usage;
    else raise exception 'invalid_catalog_trash_action';
    end case;
    return '{}'::jsonb;
end;
$$;

revoke all on function private.manage_catalog_place_trash(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function private.catalog_trip_items(jsonb, uuid), private.detach_catalog_trip_place(jsonb, uuid),
    private.detach_purged_catalog_places(), private.reject_trashed_catalog_publication(), private.catalog_place_usage(uuid)
    from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.manage_catalog_place_trash(uuid, text, jsonb) to authenticated;

create function public.manage_catalog_place_trash(p_id uuid, p_action text, p_expected jsonb default null)
returns jsonb language sql security invoker set search_path = '' as $$
    select private.manage_catalog_place_trash(p_id, p_action, p_expected);
$$;
revoke all on function public.manage_catalog_place_trash(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.manage_catalog_place_trash(uuid, text, jsonb) to authenticated;

-- Older deployed clients send the old RPC. Route it to soft deletion as well.
create or replace function public.delete_catalog_place(place_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
    perform private.manage_catalog_place_trash(place_id, 'trash', null);
end;
$$;
