create table public.catalog_places (
    id uuid primary key default gen_random_uuid(),
    name text not null check (char_length(btrim(name)) between 1 and 250),
    local_name text not null default '' check (char_length(local_name) <= 250),
    aliases text not null default '' check (char_length(aliases) <= 1000),
    category text not null check (category in ('hotel','shopping','restaurant','cafe','sightseeing','airport','subway','train','bus','parking','ferry','rest','hospital','car','fuel','beach','mountain','park','museum','activity','luggage','other')),
    lat double precision,
    lng double precision,
    address text not null default '' check (char_length(address) <= 500),
    description text not null default '' check (char_length(description) <= 3000),
    hours text not null default '' check (char_length(hours) <= 1000),
    website text not null default '' check (website = '' or (char_length(website) <= 2000 and website ~* '^https?://')),
    check ((lat is null and lng is null) or
        (lat is not null and lng is not null and lat between -90 and 90 and lng between -180 and 180))
);

create table public.catalog_place_drafts (like public.catalog_places including all);
alter table public.catalog_place_drafts add column review_note text not null default '' check (char_length(review_note) <= 3000);

create table public.saved_catalog_places (
    user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
    place_id uuid not null references public.catalog_place_drafts(id) on delete cascade,
    primary key (user_id, place_id)
);

create index catalog_places_location_idx on public.catalog_places (lat, lng) where lat is not null;
create index saved_catalog_places_place_idx on public.saved_catalog_places (place_id);

alter table public.catalog_places enable row level security;
alter table public.catalog_place_drafts enable row level security;
alter table public.saved_catalog_places enable row level security;

revoke all on public.catalog_places, public.catalog_place_drafts, public.saved_catalog_places from public, anon, authenticated;
grant select on public.catalog_places to anon, authenticated;
grant insert, update, delete on public.catalog_places to authenticated;
grant select, insert, update on public.catalog_place_drafts to authenticated;
grant select, insert, delete on public.saved_catalog_places to authenticated;

create policy "Public reads published catalog" on public.catalog_places for select to anon, authenticated using (true);
create policy "Admin manages published catalog" on public.catalog_places for all to authenticated
    using ((select exists (select from public.member_roles where user_id = (select auth.uid()) and role = 'admin')))
    with check ((select exists (select from public.member_roles where user_id = (select auth.uid()) and role = 'admin')));
create policy "Admin manages catalog drafts" on public.catalog_place_drafts for all to authenticated
    using ((select exists (select from public.member_roles where user_id = (select auth.uid()) and role = 'admin')))
    with check ((select exists (select from public.member_roles where user_id = (select auth.uid()) and role = 'admin')));
create policy "Members read their saved places" on public.saved_catalog_places for select to authenticated
    using (user_id = (select auth.uid()));
create policy "Members save published places" on public.saved_catalog_places for insert to authenticated
    with check (user_id = (select auth.uid()) and exists (select from public.catalog_places where id = place_id));
create policy "Members remove their saved places" on public.saved_catalog_places for delete to authenticated
    using (user_id = (select auth.uid()));

create function public.publish_catalog_place(place_id uuid) returns uuid
language sql security invoker set search_path = '' as $$
    insert into public.catalog_places (id, name, local_name, aliases, category, lat, lng, address, description, hours, website)
    select id, name, local_name, aliases, category, lat, lng, address, description, hours, website
    from public.catalog_place_drafts where id = place_id
    on conflict (id) do update set
        name = excluded.name, local_name = excluded.local_name, aliases = excluded.aliases,
        category = excluded.category, lat = excluded.lat, lng = excluded.lng, address = excluded.address,
        description = excluded.description, hours = excluded.hours, website = excluded.website
    returning id;
$$;

create function public.search_catalog_places(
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
        where (category_filter is null or p.category = category_filter)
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

revoke all on function public.publish_catalog_place(uuid) from public, anon, authenticated;
grant execute on function public.publish_catalog_place(uuid) to authenticated;
revoke all on function public.search_catalog_places(text, text, double precision, double precision, double precision, double precision, double precision, double precision, integer) from public, anon, authenticated;
grant execute on function public.search_catalog_places(text, text, double precision, double precision, double precision, double precision, double precision, double precision, integer) to anon, authenticated;

