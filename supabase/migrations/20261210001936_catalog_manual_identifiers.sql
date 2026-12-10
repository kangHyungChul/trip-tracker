-- Existing clients can still use the default. Only administrators may insert through the existing RLS policy.
grant insert (id) on public.catalog_categories to authenticated;

alter table public.catalog_categories
    add constraint catalog_categories_manual_id_check check (parent_id is not null or id ~ '^[a-z0-9-]{1,64}$');

-- "other" is the unassigned filter value, so it cannot identify a new region or area.
alter table public.catalog_regions
    add constraint catalog_regions_reserved_id_check check (id <> 'other' and split_part(id, ':', 2) <> 'other');
