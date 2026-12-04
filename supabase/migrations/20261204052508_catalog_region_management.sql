grant update (label) on public.catalog_regions to authenticated;
drop policy if exists "Admins rename catalog regions" on public.catalog_regions;
create policy "Admins rename catalog regions" on public.catalog_regions for update to authenticated
    using ((select exists (select from public.member_roles where user_id = (select auth.uid()) and role = 'admin')))
    with check ((select exists (select from public.member_roles where user_id = (select auth.uid()) and role = 'admin')));

create or replace function public.delete_catalog_region(region_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare target public.catalog_regions%rowtype;
begin
    if not exists (select from public.member_roles where user_id = auth.uid() and role = 'admin') then
        raise exception 'catalog_admin_required';
    end if;
    select * into target from public.catalog_regions r where r.id = region_id for update;
    if not found then raise exception 'catalog_region_missing'; end if;
    if exists (select from public.catalog_regions r where r.parent_id = target.id) then
        raise exception 'catalog_region_has_children';
    end if;
    if exists (
        select from public.trips t where
            t.payload #>> '{baseRegion,region}' = coalesce(target.parent_id, target.id)
            and (target.parent_id is null or t.payload #>> '{baseRegion,area}' = split_part(target.id, ':', 2))
    ) then raise exception 'catalog_region_used_by_trips'; end if;
    delete from public.catalog_regions r where r.id = target.id;
exception when foreign_key_violation then
    raise exception 'catalog_region_used_by_places';
end;
$$;
revoke all on function public.delete_catalog_region(text) from public, anon, authenticated;
grant execute on function public.delete_catalog_region(text) to authenticated;

create or replace function public.search_catalog_places_filtered(
    keyword text default '', category_filter text default null,
    south double precision default null, west double precision default null,
    north double precision default null, east double precision default null,
    center_lat double precision default null, center_lng double precision default null,
    radius_m integer default null,
    requested_region text default null, requested_area text default null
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
        where (requested_region is null or case when requested_region = 'other' then p.region_id is null else p.region_id = requested_region end)
          and (requested_area is null or case when requested_area = 'other' then p.area_id is null else p.area_id = requested_area end)
          and (category_filter is null or p.category = any(string_to_array(category_filter, ',')))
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
revoke all on function public.search_catalog_places_filtered(text,text,double precision,double precision,double precision,double precision,double precision,double precision,integer,text,text) from public, anon, authenticated;
grant execute on function public.search_catalog_places_filtered(text,text,double precision,double precision,double precision,double precision,double precision,double precision,integer,text,text) to anon, authenticated;
