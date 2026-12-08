create table private.catalog_import_history (
    id bigint generated always as identity primary key,
    batch_id uuid not null,
    place_id uuid not null,
    actor_id uuid not null,
    created_at timestamptz not null default now(),
    before_fields jsonb,
    after_fields jsonb not null
);

create function private.apply_catalog_import(p_batch uuid, p_id uuid, p_patch jsonb, p_before jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
    current_place public.catalog_place_drafts;
    next_place public.catalog_place_drafts;
    changes jsonb;
    previous jsonb;
    key text;
begin
    if not exists (select 1 from public.member_roles where user_id = (select auth.uid()) and role = 'admin') then
        raise exception 'catalog_admin_required';
    end if;
    if p_batch is null or p_id is null or jsonb_typeof(p_patch) is distinct from 'object' or p_patch = '{}'::jsonb
       or exists (select from jsonb_object_keys(p_patch) as keys(k) where k not in
           ('name','local_name','aliases','category','lat','lng','address','description','hours','website',
            'review_note','icon','icon_color','category_details','region_id','area_id','image_paths')) then
        raise exception 'invalid_catalog_import';
    end if;

    select * into current_place from public.catalog_place_drafts where id = p_id for update;
    if p_before is null then
        if found or exists (select from private.catalog_place_tombstones where place_id = p_id) then
            raise exception 'catalog_import_conflict';
        end if;
        next_place := jsonb_populate_record(null::public.catalog_place_drafts, p_patch);
        insert into public.catalog_place_drafts (id, name, local_name, aliases, category, lat, lng, address,
            description, hours, website, review_note, icon, icon_color, category_details, region_id, area_id, image_paths)
        values (p_id, next_place.name, coalesce(next_place.local_name, ''), coalesce(next_place.aliases, ''),
            next_place.category, next_place.lat, next_place.lng, coalesce(next_place.address, ''),
            coalesce(next_place.description, ''), coalesce(next_place.hours, ''), coalesce(next_place.website, ''),
            coalesce(next_place.review_note, ''), next_place.icon, next_place.icon_color,
            coalesce(next_place.category_details, '{}'::jsonb), next_place.region_id, next_place.area_id,
            coalesce(next_place.image_paths, '{}'))
        returning * into next_place;
    else
        if not found or current_place.trashed_at is not null or jsonb_typeof(p_before) is distinct from 'object' then
            raise exception 'catalog_import_conflict';
        end if;
        for key in select jsonb_object_keys(p_patch) loop
            if (to_jsonb(current_place)->key) is distinct from (p_before->key) then
                raise exception 'catalog_import_conflict';
            end if;
        end loop;
        next_place := jsonb_populate_record(current_place, p_patch);
        update public.catalog_place_drafts set
            name = next_place.name, local_name = next_place.local_name, aliases = next_place.aliases,
            category = next_place.category, lat = next_place.lat, lng = next_place.lng, address = next_place.address,
            description = next_place.description, hours = next_place.hours, website = next_place.website,
            review_note = next_place.review_note, icon = next_place.icon, icon_color = next_place.icon_color,
            category_details = next_place.category_details, region_id = next_place.region_id,
            area_id = next_place.area_id, image_paths = next_place.image_paths
        where id = p_id;
        if (p_patch - 'lat' - 'lng') = '{}'::jsonb then
            update public.catalog_places set lat = next_place.lat, lng = next_place.lng where id = p_id;
        end if;
        select jsonb_object_agg(k, to_jsonb(current_place)->k) into previous from jsonb_object_keys(p_patch) as keys(k);
    end if;
    select jsonb_object_agg(k, to_jsonb(next_place)->k) into changes from jsonb_object_keys(p_patch) as keys(k);
    insert into private.catalog_import_history (batch_id, place_id, actor_id, before_fields, after_fields)
        values (p_batch, p_id, auth.uid(), previous, changes);
    return p_id;
end;
$$;

revoke all on function private.apply_catalog_import(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function private.apply_catalog_import(uuid, uuid, jsonb, jsonb) to authenticated;

create function public.apply_catalog_import(p_batch uuid, p_id uuid, p_patch jsonb, p_before jsonb)
returns uuid language sql security invoker set search_path = '' as $$
    select private.apply_catalog_import(p_batch, p_id, p_patch, p_before);
$$;
revoke all on function public.apply_catalog_import(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.apply_catalog_import(uuid, uuid, jsonb, jsonb) to authenticated;
