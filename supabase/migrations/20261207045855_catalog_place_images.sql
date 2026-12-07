-- The first path is the cover. Draft changes become visible only on publication.
alter table public.catalog_place_drafts
    add column image_paths text[] not null default '{}',
    add constraint catalog_place_drafts_image_limit check (
        cardinality(image_paths) <= 5 and
        (cardinality(image_paths) = 0 or
            (array_ndims(image_paths) = 1 and array_position(image_paths, null) is null and
             array_to_string(image_paths, ',') ~ ('^' || id::text || '/[0-9a-f-]{36}\.(jpg|png|webp)(,' || id::text || '/[0-9a-f-]{36}\.(jpg|png|webp))*$')))
    );

alter table public.catalog_places
    add column image_paths text[] not null default '{}',
    add constraint catalog_places_image_limit check (
        cardinality(image_paths) <= 5 and
        (cardinality(image_paths) = 0 or
            (array_ndims(image_paths) = 1 and array_position(image_paths, null) is null and
             array_to_string(image_paths, ',') ~ ('^' || id::text || '/[0-9a-f-]{36}\.(jpg|png|webp)(,' || id::text || '/[0-9a-f-]{36}\.(jpg|png|webp))*$')))
    );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('catalog-place-images', 'catalog-place-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Catalog admins upload place images" on storage.objects
    for insert to authenticated with check (
        bucket_id = 'catalog-place-images'
        and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
        and (select exists (select from public.member_roles where user_id = (select auth.uid()) and role = 'admin'))
    );

create policy "Catalog admins read place images" on storage.objects
    for select to authenticated using (
        bucket_id = 'catalog-place-images'
        and (select exists (select from public.member_roles where user_id = (select auth.uid()) and role = 'admin'))
    );

create policy "Visitors read published place images" on storage.objects
    for select to anon, authenticated using (
        bucket_id = 'catalog-place-images'
        and exists (select from public.catalog_places p where p.image_paths @> array[storage.objects.name])
    );

create or replace function public.publish_catalog_place(place_id uuid) returns uuid
language sql security invoker set search_path = '' as $$
    insert into public.catalog_places
        (id, name, local_name, aliases, category, lat, lng, address, description, hours, website, icon, icon_color, category_details, region_id, area_id, image_paths)
    select id, name, local_name, aliases, category, lat, lng, address, description, hours, website, icon, icon_color, category_details, region_id, area_id, image_paths
    from public.catalog_place_drafts where id = place_id
    on conflict (id) do update set
        name = excluded.name, local_name = excluded.local_name, aliases = excluded.aliases,
        category = excluded.category, lat = excluded.lat, lng = excluded.lng, address = excluded.address,
        description = excluded.description, hours = excluded.hours, website = excluded.website,
        icon = excluded.icon, icon_color = excluded.icon_color, category_details = excluded.category_details,
        region_id = excluded.region_id, area_id = excluded.area_id, image_paths = excluded.image_paths
    returning id;
$$;
