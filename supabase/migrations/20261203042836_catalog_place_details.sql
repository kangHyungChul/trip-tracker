alter table public.catalog_places
    add column icon text check (icon is null or icon in ('hotel','shopping','restaurant','cafe','sightseeing','airport','subway','train','bus','parking','ferry','rest','hospital','car','fuel','beach','mountain','park','museum','activity','luggage','other')),
    add column icon_color text check (icon_color is null or icon_color ~ '^#[0-9A-Fa-f]{6}$'),
    add column category_details jsonb not null default '{}'::jsonb
        check (jsonb_typeof(category_details) = 'object' and pg_column_size(category_details) <= 16384);

alter table public.catalog_place_drafts
    add column icon text check (icon is null or icon in ('hotel','shopping','restaurant','cafe','sightseeing','airport','subway','train','bus','parking','ferry','rest','hospital','car','fuel','beach','mountain','park','museum','activity','luggage','other')),
    add column icon_color text check (icon_color is null or icon_color ~ '^#[0-9A-Fa-f]{6}$'),
    add column category_details jsonb not null default '{}'::jsonb
        check (jsonb_typeof(category_details) = 'object' and pg_column_size(category_details) <= 16384);

create or replace function public.publish_catalog_place(place_id uuid) returns uuid
language sql security invoker set search_path = '' as $$
    insert into public.catalog_places
        (id, name, local_name, aliases, category, lat, lng, address, description, hours, website, icon, icon_color, category_details)
    select id, name, local_name, aliases, category, lat, lng, address, description, hours, website, icon, icon_color, category_details
    from public.catalog_place_drafts where id = place_id
    on conflict (id) do update set
        name = excluded.name, local_name = excluded.local_name, aliases = excluded.aliases,
        category = excluded.category, lat = excluded.lat, lng = excluded.lng, address = excluded.address,
        description = excluded.description, hours = excluded.hours, website = excluded.website,
        icon = excluded.icon, icon_color = excluded.icon_color, category_details = excluded.category_details
    returning id;
$$;


-- A single category still works for older clients. Groups send comma-separated category IDs.
create or replace function public.search_catalog_places(
    keyword text default '', category_filter text default null,
    south double precision default null, west double precision default null,
    north double precision default null, east double precision default null,
    center_lat double precision default null, center_lng double precision default null,
    radius_m integer default null
) returns table (place public.catalog_places, distance_m double precision)
language sql stable security invoker set search_path = '' as $$
    with matches as (
        select p as place,
            case when radius_m is not null then
                12742000 * asin(sqrt(least(1,
                    power(sin(radians(p.lat - center_lat) / 2), 2) +
                    cos(radians(center_lat)) * cos(radians(p.lat)) *
                    power(sin(radians(p.lng - center_lng) / 2), 2)
                )))
            end as distance_m,
            strpos(lower(p.name), lower(btrim(keyword))) > 0 as name_match
        from public.catalog_places p
        where (category_filter is null or p.category = any(string_to_array(category_filter, ',')))
          and (btrim(keyword) = '' or strpos(lower(concat_ws(' ', p.name, p.local_name, p.aliases, p.address)), lower(btrim(keyword))) > 0)
          and (south is null or (
            p.lat between south and north and
            case when west <= east then p.lng between west and east else p.lng >= west or p.lng <= east end
          ))
          and (radius_m is null or (
            radius_m in (100, 300, 500, 1000)
            and p.lat between center_lat - radius_m / 110000.0 and center_lat + radius_m / 110000.0
            and center_lng between -180 and 180 and center_lat between -90 and 90
          ))
    )
    select m.place, m.distance_m from matches m
    where radius_m is null or m.distance_m <= radius_m
    order by m.distance_m nulls last, m.name_match desc, (m.place).name, (m.place).id
    limit 100;
$$;
