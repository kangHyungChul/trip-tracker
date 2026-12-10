alter table public.catalog_regions add column deleted_at timestamptz;
alter table public.catalog_categories add column deleted_at timestamptz;

-- IDs stay reserved by their primary keys. Display names only need to be unique among active entries.
drop index public.catalog_regions_parent_name;
create unique index catalog_regions_parent_name on public.catalog_regions (coalesce(parent_id, ''), lower(btrim(label)))
    where deleted_at is null;
drop index public.catalog_categories_visible_name;
create unique index catalog_categories_visible_name on public.catalog_categories (lower(btrim(label)))
    where parent_id is null and deleted_at is null;

alter policy "Read catalog regions" on public.catalog_regions using (deleted_at is null);
alter policy "Read catalog categories" on public.catalog_categories using (deleted_at is null);
drop policy "Admins manage catalog categories" on public.catalog_categories;
create policy "Admins add catalog categories" on public.catalog_categories for insert to authenticated
with check (deleted_at is null and parent_id is null and (select exists (
    select from public.member_roles where user_id = (select auth.uid()) and role::text in ('admin','super_admin')
)));
create policy "Admins edit catalog categories" on public.catalog_categories for update to authenticated
using (deleted_at is null and parent_id is null and (select exists (
    select from public.member_roles where user_id = (select auth.uid()) and role::text in ('admin','super_admin')
)))
with check (deleted_at is null and parent_id is null);
revoke delete on public.catalog_categories from authenticated;

create function private.sync_catalog_category_alias_status()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    if new.parent_id is null and new.deleted_at is distinct from old.deleted_at then
        update public.catalog_categories set deleted_at = new.deleted_at where parent_id = new.id;
    end if;
    return new;
end;
$$;
revoke all on function private.sync_catalog_category_alias_status() from public, anon, authenticated;
create trigger sync_catalog_category_alias_status after update of deleted_at on public.catalog_categories
    for each row execute function private.sync_catalog_category_alias_status();

create function private.require_active_catalog_region_parent()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    if new.parent_id is not null and new.deleted_at is null then
        perform from public.catalog_regions r where r.id = new.parent_id and r.deleted_at is null for share;
        if not found then raise exception 'catalog_region_parent_archived'; end if;
    end if;
    return new;
end;
$$;
revoke all on function private.require_active_catalog_region_parent() from public, anon, authenticated;
create trigger require_active_catalog_region_parent before insert or update of parent_id, deleted_at on public.catalog_regions
    for each row execute function private.require_active_catalog_region_parent();

create function private.require_active_catalog_place_taxonomy()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
    category_root text;
    region_key text;
begin
    if tg_op = 'INSERT' or new.category is distinct from old.category then
        select coalesce(c.parent_id,c.id) into category_root from public.catalog_categories c where c.id = new.category;
        perform from public.catalog_categories c where c.id = category_root and c.deleted_at is null for share;
        if not found or not exists (select from public.catalog_categories c where c.id = new.category and c.deleted_at is null)
        then raise exception 'catalog_category_archived' using errcode = '23503'; end if;
    end if;
    if tg_op = 'INSERT' or new.region_id is distinct from old.region_id or new.area_id is distinct from old.area_id then
        foreach region_key in array array[new.region_id,new.area_id] loop
            if region_key is null then continue; end if;
            perform from public.catalog_regions r where r.id = region_key and r.deleted_at is null for share;
            if not found then raise exception 'catalog_region_archived' using errcode = '23503'; end if;
        end loop;
    end if;
    return new;
end;
$$;
revoke all on function private.require_active_catalog_place_taxonomy() from public, anon, authenticated;
create trigger require_active_catalog_place_taxonomy before insert or update of category, region_id, area_id on public.catalog_places
    for each row execute function private.require_active_catalog_place_taxonomy();
create trigger require_active_catalog_place_taxonomy before insert or update of category, region_id, area_id on public.catalog_place_drafts
    for each row execute function private.require_active_catalog_place_taxonomy();

create function private.archive_catalog_region(region_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare target public.catalog_regions%rowtype;
begin
    perform private.require_catalog_admin();
    select * into target from public.catalog_regions r where r.id = region_id and r.deleted_at is null for update;
    if not found then raise exception 'catalog_region_missing'; end if;
    if exists (select from public.catalog_regions r where r.parent_id = target.id and r.deleted_at is null)
    then raise exception 'catalog_region_has_children'; end if;
    if exists (select from public.trips t where
        t.payload #>> '{baseRegion,region}' = coalesce(target.parent_id, target.id)
        and (target.parent_id is null or t.payload #>> '{baseRegion,area}' = split_part(target.id, ':', 2)))
    then raise exception 'catalog_region_used_by_trips'; end if;
    if exists (select from public.catalog_place_drafts p where p.region_id = target.id or p.area_id = target.id)
        or exists (select from public.catalog_places p where p.region_id = target.id or p.area_id = target.id)
    then raise exception 'catalog_region_used_by_places'; end if;
    update public.catalog_regions r set deleted_at = now() where r.id = target.id;
end;
$$;
revoke all on function private.archive_catalog_region(text) from public, anon, authenticated;
grant execute on function private.archive_catalog_region(text) to authenticated;
create or replace function public.delete_catalog_region(region_id text)
returns void language sql security invoker set search_path = '' as $$
    select private.archive_catalog_region($1);
$$;
-- Close the previous invoker target where the RPC boundary hardening migration was applied.
do $$ begin
    if to_regprocedure('private.delete_catalog_region(text)') is not null then
        revoke all on function private.delete_catalog_region(text) from public, anon, authenticated;
    end if;
end $$;

create function private.archive_catalog_category(category_id text)
returns void language plpgsql security definer set search_path = '' as $$
declare ids text[];
begin
    perform private.require_catalog_admin();
    perform from public.catalog_categories c where c.id = category_id and c.parent_id is null and c.deleted_at is null for update;
    if not found then raise exception 'catalog_category_missing'; end if;
    select array_agg(c.id) into ids from public.catalog_categories c where c.id = category_id or c.parent_id = category_id;
    if exists (select from public.catalog_place_drafts p where p.category = any(ids))
        or exists (select from public.catalog_places p where p.category = any(ids))
    then raise exception 'catalog_category_used_by_places' using errcode = '23503'; end if;
    if exists (
        select from public.trips t cross join unnest(ids) c(id)
        where t.payload @> jsonb_build_object('candidates', jsonb_build_array(jsonb_build_object('category', c.id)))
           or t.payload @> jsonb_build_object('days', jsonb_build_array(
                jsonb_build_object('stops', jsonb_build_array(jsonb_build_object('category', c.id)))))
    ) then raise exception 'catalog_category_used_by_trips' using errcode = '23503'; end if;
    update public.catalog_categories c set deleted_at = now() where c.id = category_id;
end;
$$;
revoke all on function private.archive_catalog_category(text) from public, anon, authenticated;
grant execute on function private.archive_catalog_category(text) to authenticated;
create function public.archive_catalog_category(category_id text)
returns void language sql security invoker set search_path = '' as $$
    select private.archive_catalog_category($1);
$$;
revoke all on function public.archive_catalog_category(text) from public, anon, authenticated;
grant execute on function public.archive_catalog_category(text) to authenticated;
