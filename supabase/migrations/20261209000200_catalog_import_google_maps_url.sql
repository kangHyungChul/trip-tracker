do $migration$
declare
    definition text := pg_get_functiondef('private.apply_catalog_import(uuid,uuid,jsonb,jsonb,boolean)'::regprocedure);
    old_parts text[] := array[$s$'area_id','image_paths'))$s$, $s$area_id, image_paths)$s$, $s$coalesce(next_place.image_paths, '{}'))$s$, $s$image_paths = next_place.image_paths$s$];
    new_parts text[] := array[$s$'area_id','image_paths','google_maps_url'))$s$, $s$area_id, image_paths, google_maps_url)$s$, $s$coalesce(next_place.image_paths, '{}'), next_place.google_maps_url)$s$, $s$image_paths = next_place.image_paths, google_maps_url = next_place.google_maps_url$s$];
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
