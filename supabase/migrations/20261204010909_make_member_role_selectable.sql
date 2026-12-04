create type public.member_role as enum ('member', 'admin');

drop policy "Admin manages published catalog" on public.catalog_places;
drop policy "Admin manages catalog drafts" on public.catalog_place_drafts;

alter table public.member_roles
    alter column role drop default,
    drop constraint member_roles_role_check;

alter table public.member_roles
    alter column role type public.member_role using role::public.member_role,
    alter column role set default 'member'::public.member_role;

create policy "Admin manages published catalog" on public.catalog_places for all to authenticated
    using ((select exists (select from public.member_roles where user_id = (select auth.uid()) and role = 'admin')))
    with check ((select exists (select from public.member_roles where user_id = (select auth.uid()) and role = 'admin')));

create policy "Admin manages catalog drafts" on public.catalog_place_drafts for all to authenticated
    using ((select exists (select from public.member_roles where user_id = (select auth.uid()) and role = 'admin')))
    with check ((select exists (select from public.member_roles where user_id = (select auth.uid()) and role = 'admin')));
