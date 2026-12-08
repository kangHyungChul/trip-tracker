alter table public.catalog_place_drafts add column google_maps_url text;
alter table public.catalog_places add column google_maps_url text;

create or replace function public.publish_catalog_place(place_id uuid) returns uuid
language sql security invoker set search_path = '' as $$
    insert into public.catalog_places
        (id, name, local_name, aliases, category, lat, lng, address, description, hours, website, icon, icon_color, category_details, region_id, area_id, image_paths, google_maps_url)
    select id, name, local_name, aliases, category, lat, lng, address, description, hours, website, icon, icon_color, category_details, region_id, area_id, image_paths, google_maps_url
    from public.catalog_place_drafts where id = place_id
    on conflict (id) do update set
        name = excluded.name, local_name = excluded.local_name, aliases = excluded.aliases,
        category = excluded.category, lat = excluded.lat, lng = excluded.lng, address = excluded.address,
        description = excluded.description, hours = excluded.hours, website = excluded.website,
        icon = excluded.icon, icon_color = excluded.icon_color, category_details = excluded.category_details,
        region_id = excluded.region_id, area_id = excluded.area_id, image_paths = excluded.image_paths,
        google_maps_url = excluded.google_maps_url
    returning id;
$$;
