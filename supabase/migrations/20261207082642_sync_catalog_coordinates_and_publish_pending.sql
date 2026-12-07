-- Save coordinates to the draft and any existing public row in one transaction.
create or replace function public.correct_catalog_place_coordinates(
    place_id uuid, original_name text, original_local_name text, original_address text,
    original_lat double precision, original_lng double precision,
    corrected_lat double precision, corrected_lng double precision
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
    draft public.catalog_place_drafts;
    published public.catalog_places;
begin
    if corrected_lat is null or corrected_lng is null
        or corrected_lat not between -90 and 90 or corrected_lng not between -180 and 180 then
        raise exception 'catalog_invalid_coordinates' using errcode = '22023';
    end if;

    update public.catalog_place_drafts d
    set lat = corrected_lat, lng = corrected_lng
    where d.id = place_id
        and d.name = original_name and d.local_name = original_local_name and d.address = original_address
        and d.lat is not distinct from original_lat and d.lng is not distinct from original_lng
    returning d.* into draft;
    if not found then
        return null;
    end if;

    update public.catalog_places p
    set lat = corrected_lat, lng = corrected_lng
    where p.id = place_id
    returning p.* into published;

    return jsonb_build_object('draft', to_jsonb(draft), 'published', to_jsonb(published));
end;
$$;

revoke all on function public.correct_catalog_place_coordinates(uuid, text, text, text, double precision, double precision, double precision, double precision) from public, anon, authenticated;
grant execute on function public.correct_catalog_place_coordinates(uuid, text, text, text, double precision, double precision, double precision, double precision) to authenticated;

-- Publish existing pending edits. The join keeps never-published and unpublished drafts private.
update public.catalog_places p
set name = d.name, local_name = d.local_name, aliases = d.aliases, category = d.category,
    lat = d.lat, lng = d.lng, address = d.address, description = d.description,
    hours = d.hours, website = d.website, icon = d.icon, icon_color = d.icon_color,
    category_details = d.category_details, region_id = d.region_id, area_id = d.area_id, image_paths = d.image_paths
from public.catalog_place_drafts d
where p.id = d.id and (to_jsonb(d) - 'review_note' - 'icon_color', lower(d.icon_color)) is distinct from (to_jsonb(p) - 'icon_color', lower(p.icon_color));
