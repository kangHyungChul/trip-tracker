create table public.catalog_categories (
    id text primary key default ('category-' || gen_random_uuid()::text),
    parent_id text references public.catalog_categories(id) on delete cascade,
    label text not null check (char_length(btrim(label)) between 1 and 80),
    default_icon text not null check (default_icon in (
        'hotel','shopping','restaurant','cafe','sightseeing','airport','subway','train','bus','parking','ferry',
        'rest','hospital','car','fuel','beach','mountain','park','museum','activity','luggage','other',
        'hotSpring','temple','arcade','convenience','tram'
    )),
    sort_order integer not null default 100
);

create unique index catalog_categories_visible_name
    on public.catalog_categories (lower(btrim(label))) where parent_id is null;

insert into public.catalog_categories (id,label,default_icon,sort_order) values
    ('sightseeing','관광·체험','sightseeing',10),('restaurant','식당','restaurant',20),('cafe','카페','cafe',30),
    ('shopping','쇼핑','shopping',40),('hotel','숙소','hotel',50),('train','교통','train',60),('other','기타','other',70);

-- Older snapshots use specific icon IDs as category values. Keep them as aliases of the existing visible categories.
insert into public.catalog_categories (id,parent_id,label,default_icon)
select alias, parent, alias, alias
from (values
    ('sightseeing',array['museum','park','mountain','beach','activity','hotSpring','temple','arcade']),
    ('shopping',array['convenience']),
    ('train',array['airport','subway','bus','ferry','parking','car','fuel','tram']),
    ('other',array['rest','hospital','luggage'])
) groups(parent,aliases) cross join lateral unnest(aliases) alias;

-- LIKE INCLUDING ALL can carry the original constraint name over to the drafts table.
do $$
declare
    legacy record;
begin
    for legacy in
        select c.conrelid::regclass as relation, c.conname
        from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attname = 'category'
        where c.conrelid in ('public.catalog_places'::regclass,'public.catalog_place_drafts'::regclass)
          and c.contype = 'c' and c.conkey = array[a.attnum]
    loop
        execute format('alter table %s drop constraint %I', legacy.relation, legacy.conname);
    end loop;
end $$;
alter table public.catalog_places add constraint catalog_places_category_id_fkey foreign key (category) references public.catalog_categories(id);
alter table public.catalog_place_drafts add constraint catalog_place_drafts_category_id_fkey foreign key (category) references public.catalog_categories(id);

create index catalog_categories_parent_idx on public.catalog_categories(parent_id);
create index catalog_places_category_idx on public.catalog_places(category);
create index catalog_place_drafts_category_idx on public.catalog_place_drafts(category);

alter table public.catalog_categories enable row level security;
revoke all on public.catalog_categories from public, anon, authenticated;
grant select on public.catalog_categories to anon, authenticated;
grant insert (label,default_icon), update (label,default_icon), delete on public.catalog_categories to authenticated;
create policy "Read catalog categories" on public.catalog_categories for select to anon, authenticated using (true);
create policy "Admins manage catalog categories" on public.catalog_categories for all to authenticated
using (parent_id is null and (select exists (
    select from public.member_roles where user_id = (select auth.uid()) and role::text in ('admin','super_admin')
)))
with check (parent_id is null and (select exists (
    select from public.member_roles where user_id = (select auth.uid()) and role::text in ('admin','super_admin')
)));

-- Catalog places are protected by foreign keys. Directly added trip places also carry category IDs in their JSON.
create function private.guard_catalog_category_trip_references()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
    category_entry jsonb := jsonb_build_object('category', old.id);
begin
    if exists (select from public.trips t
        where t.payload @> jsonb_build_object('candidates', jsonb_build_array(category_entry))
           or t.payload @> jsonb_build_object('days', jsonb_build_array(
                jsonb_build_object('stops', jsonb_build_array(category_entry)))))
    then
        raise exception 'catalog_category_used_by_trips' using errcode = '23503';
    end if;
    return old;
end;
$$;
revoke all on function private.guard_catalog_category_trip_references() from public, anon, authenticated;
create trigger guard_catalog_category_trip_references before delete on public.catalog_categories
    for each row execute function private.guard_catalog_category_trip_references();
