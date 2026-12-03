-- Supabase Auth owns accounts. This table stores explicit application roles.
-- A confirmed account without a row has ordinary member access.
create table public.member_roles (
    user_id uuid primary key references auth.users(id) on delete cascade,
    role text not null default 'member' check (role in ('member', 'admin'))
);

alter table public.member_roles enable row level security;

revoke all on table public.member_roles from public, anon, authenticated;
grant select on table public.member_roles to authenticated;

create policy "Members can read their own role"
    on public.member_roles
    for select
    to authenticated
    using (user_id = (select auth.uid()));

