-- Supabase Table Editor can identify each member by email and edit only their role.
alter table public.member_roles add column email text;

revoke select on public.member_roles from authenticated;
grant select (user_id, role) on public.member_roles to authenticated;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create function private.sync_member_role_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.member_roles (user_id, email)
    values (new.id, new.email)
    on conflict (user_id) do update set email = excluded.email;
    return new;
end;
$$;

revoke all on function private.sync_member_role_email() from public, anon, authenticated;

create trigger sync_member_role_email
after insert or update of email on auth.users
for each row execute function private.sync_member_role_email();

insert into public.member_roles (user_id, email)
select id, email from auth.users
on conflict (user_id) do update set email = excluded.email;

