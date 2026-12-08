alter policy "Visitors read published place images" on storage.objects using (
    bucket_id = 'catalog-place-images'
    and exists (
        select from public.catalog_places p
        where p.id::text = split_part(storage.objects.name, '/', 1)
          and (p.image_paths @> array[storage.objects.name]
            or p.category_details->'menuItems' @> jsonb_build_array(jsonb_build_object('photoPath', storage.objects.name)))
    )
);

alter policy "Catalog admins delete unreferenced place images" on storage.objects using (
    bucket_id = 'catalog-place-images'
    and (select exists (
        select from public.member_roles where user_id = (select auth.uid()) and role::text in ('admin', 'super_admin')
    ))
    and not exists (
        select from public.catalog_place_drafts d
        where d.id::text = split_part(storage.objects.name, '/', 1)
          and (d.image_paths @> array[storage.objects.name]
            or d.category_details->'menuItems' @> jsonb_build_array(jsonb_build_object('photoPath', storage.objects.name)))
    )
    and not exists (
        select from public.catalog_places p
        where p.id::text = split_part(storage.objects.name, '/', 1)
          and (p.image_paths @> array[storage.objects.name]
            or p.category_details->'menuItems' @> jsonb_build_array(jsonb_build_object('photoPath', storage.objects.name)))
    )
);
