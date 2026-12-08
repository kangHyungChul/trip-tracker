alter table public.catalog_place_drafts add column short_description text not null default '' check (char_length(short_description) <= 100 and short_description !~ '[\r\n]');
alter table public.catalog_places add column short_description text not null default '' check (char_length(short_description) <= 100 and short_description !~ '[\r\n]');

create or replace function public.publish_catalog_place(place_id uuid) returns uuid
language sql security invoker set search_path = '' as $$
    insert into public.catalog_places
        (id, name, local_name, aliases, category, lat, lng, address, description, hours, website, icon, icon_color, category_details, region_id, area_id, image_paths, google_maps_url, short_description)
    select id, name, local_name, aliases, category, lat, lng, address, description, hours, website, icon, icon_color, category_details, region_id, area_id, image_paths, google_maps_url, short_description
    from public.catalog_place_drafts where id = place_id
    on conflict (id) do update set
        name = excluded.name, local_name = excluded.local_name, aliases = excluded.aliases,
        category = excluded.category, lat = excluded.lat, lng = excluded.lng, address = excluded.address,
        description = excluded.description, hours = excluded.hours, website = excluded.website,
        icon = excluded.icon, icon_color = excluded.icon_color, category_details = excluded.category_details,
        region_id = excluded.region_id, area_id = excluded.area_id, image_paths = excluded.image_paths,
        google_maps_url = excluded.google_maps_url, short_description = excluded.short_description
    returning id;
$$;

do $migration$
declare
    definition text := pg_get_functiondef('private.apply_catalog_import(uuid,uuid,jsonb,jsonb,boolean)'::regprocedure);
    old_parts text[] := array[$s$'google_maps_url'))$s$, $s$image_paths, google_maps_url)$s$, $s$next_place.google_maps_url)$s$, $s$google_maps_url = next_place.google_maps_url$s$];
    new_parts text[] := array[$s$'google_maps_url','short_description'))$s$, $s$image_paths, google_maps_url, short_description)$s$, $s$next_place.google_maps_url, coalesce(next_place.short_description, ''))$s$, $s$google_maps_url = next_place.google_maps_url, short_description = next_place.short_description$s$];
begin
    for i in 1..array_length(old_parts, 1) loop
        if strpos(definition, old_parts[i]) = 0 then
            raise exception 'Unexpected catalog import function definition';
        end if;
        definition := replace(definition, old_parts[i], new_parts[i]);
    end loop;
    execute definition;
end;
$migration$;
