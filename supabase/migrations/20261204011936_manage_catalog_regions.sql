create table public.catalog_regions (
    id text primary key,
    parent_id text references public.catalog_regions(id),
    label text not null check (char_length(btrim(label)) between 1 and 80),
    south double precision, west double precision, north double precision, east double precision,
    unique (id, parent_id),
    check ((parent_id is null and id ~ '^[a-z0-9-]{1,64}$')
        or (parent_id is not null and parent_id !~ ':' and id ~ '^[a-z0-9-]{1,64}:[a-z0-9-]{1,64}$'
            and split_part(id, ':', 1) = parent_id))
);

create unique index catalog_regions_parent_name on public.catalog_regions (coalesce(parent_id, ''), lower(btrim(label)));
alter table public.catalog_regions enable row level security;
revoke all on public.catalog_regions from public, anon, authenticated;
grant select on public.catalog_regions to anon, authenticated;
grant insert (id, parent_id, label) on public.catalog_regions to authenticated;
create policy "Read catalog regions" on public.catalog_regions for select to anon, authenticated using (true);
create policy "Admins add catalog regions" on public.catalog_regions for insert to authenticated
    with check ((select exists (select from public.member_roles where user_id = (select auth.uid()) and role = 'admin')));

insert into public.catalog_regions (id, parent_id, label, south, west, north, east) values
    ('hakodate', null, '하코다테', 41.68, 140.45, 42.15, 141.2),
    ('hakodate:station', 'hakodate', '하코다테역·아침시장', 41.768, 140.721, 41.785, 140.764),
    ('hakodate:bay', 'hakodate', '모토마치·베이', 41.7, 140.65, 41.773, 140.721),
    ('hakodate:goryokaku', 'hakodate', '고료카쿠·혼초', 41.783, 140.718, 41.86, 140.773),
    ('hakodate:yunokawa', 'hakodate', '유노카와·공항', 41.74, 140.773, 41.807, 140.93),
    ('kagoshima', null, '가고시마', 30.9, 129.9, 32.45, 131.25),
    ('kagoshima:city', 'kagoshima', '가고시마 시내', 31.43, 130.47, 31.675, 130.586),
    ('kagoshima:sakurajima', 'kagoshima', '사쿠라지마', 31.53, 130.587, 31.663, 130.76),
    ('kagoshima:ibusuki', 'kagoshima', '이부스키·지란', 31.12, 130.39, 31.43, 130.7),
    ('kagoshima:airport', 'kagoshima', '기리시마·공항', 31.73, 130.61, 32.1, 130.94);

alter table public.catalog_place_drafts
    add column region_id text references public.catalog_regions(id),
    add column area_id text,
    add foreign key (area_id, region_id) references public.catalog_regions(id, parent_id),
    add check (region_id is null or region_id !~ ':'),
    add check (area_id is null or region_id is not null);
create index catalog_place_drafts_region_idx on public.catalog_place_drafts(region_id, area_id);

update public.catalog_place_drafts p
set region_id = match.region_id, area_id = match.area_id
from (
    select p.id, r.id region_id,
        (select a.id from public.catalog_regions a
         where a.parent_id = r.id and p.lat between a.south and a.north and p.lng between a.west and a.east
         order by case split_part(a.id, ':', 2) when 'station' then 0 when 'city' then 0 when 'bay' then 1 when 'goryokaku' then 2 else 3 end, a.id limit 1) area_id
    from public.catalog_place_drafts p
    join public.catalog_regions r on r.parent_id is null and p.lat between r.south and r.north and p.lng between r.west and r.east
) match
where p.id = match.id;

alter table public.catalog_places
    add column region_id text references public.catalog_regions(id),
    add column area_id text,
    add foreign key (area_id, region_id) references public.catalog_regions(id, parent_id),
    add check (region_id is null or region_id !~ ':'),
    add check (area_id is null or region_id is not null);
create index catalog_places_region_idx on public.catalog_places(region_id, area_id);

update public.catalog_places p
set region_id = match.region_id, area_id = match.area_id
from (
    select p.id, r.id region_id,
        (select a.id from public.catalog_regions a
         where a.parent_id = r.id and p.lat between a.south and a.north and p.lng between a.west and a.east
         order by case split_part(a.id, ':', 2) when 'station' then 0 when 'city' then 0 when 'bay' then 1 when 'goryokaku' then 2 else 3 end, a.id limit 1) area_id
    from public.catalog_places p
    join public.catalog_regions r on r.parent_id is null and p.lat between r.south and r.north and p.lng between r.west and r.east
) match
where p.id = match.id;

create or replace function public.publish_catalog_place(place_id uuid) returns uuid
language sql security invoker set search_path = '' as $$
    insert into public.catalog_places
        (id, name, local_name, aliases, category, lat, lng, address, description, hours, website, icon, icon_color, category_details, region_id, area_id)
    select id, name, local_name, aliases, category, lat, lng, address, description, hours, website, icon, icon_color, category_details, region_id, area_id
    from public.catalog_place_drafts where id = place_id
    on conflict (id) do update set
        name = excluded.name, local_name = excluded.local_name, aliases = excluded.aliases,
        category = excluded.category, lat = excluded.lat, lng = excluded.lng, address = excluded.address,
        description = excluded.description, hours = excluded.hours, website = excluded.website,
        icon = excluded.icon, icon_color = excluded.icon_color, category_details = excluded.category_details,
        region_id = excluded.region_id, area_id = excluded.area_id
    returning id;
$$;



create function public.search_catalog_places_in_region(
    keyword text, category_filter text, requested_region text, requested_area text
) returns table (place public.catalog_places, distance_m double precision)
language sql stable security invoker set search_path = '' as $$
    select p, null::double precision from public.catalog_places p
    where (case when requested_region = 'other' then p.region_id is null
               else p.region_id = requested_region end)
      and (requested_area is null or case when requested_area = 'other' then p.area_id is null
                                          else p.area_id = requested_area end)
      and (category_filter is null or p.category = any(string_to_array(category_filter, ',')))
      and (btrim(keyword) = '' or strpos(lower(concat_ws(' ', p.name, p.local_name, p.aliases, p.address)), lower(btrim(keyword))) > 0)
    order by strpos(lower(p.name), lower(btrim(keyword))) > 0 desc, p.name, p.id
    limit 100;
$$;
revoke all on function public.search_catalog_places_in_region(text, text, text, text) from public;
grant execute on function public.search_catalog_places_in_region(text, text, text, text) to anon, authenticated;
-- An already-open older client can omit the new key when it saves a trip.
create function private.keep_trip_base_region()
returns trigger language plpgsql set search_path = '' as $$
begin
    if old.payload ? 'baseRegion' and not (new.payload ? 'baseRegion') then
        new.payload := jsonb_set(new.payload, '{baseRegion}', old.payload->'baseRegion', true);
    end if;
    return new;
end;
$$;
revoke all on function private.keep_trip_base_region() from public, anon, authenticated;
create trigger keep_trip_base_region before update of payload on public.trips
for each row execute function private.keep_trip_base_region();
;
