alter table public.trips add column if not exists owner_id uuid references auth.users(id) on delete cascade;

-- The confirmed migration assigns the existing shared trips to the sole registered member.
do $$
declare legacy_owner uuid;
begin
    if exists (select 1 from public.trips where owner_id is null) then
        select id into strict legacy_owner from auth.users;
        update public.trips set owner_id = legacy_owner where owner_id is null;
    end if;
end;
$$;
alter table public.trips alter column owner_id set not null;
alter table public.trips alter column owner_id set default auth.uid();
create index if not exists trips_owner_idx on public.trips(owner_id);

create table if not exists private.trip_editors (
    trip_id text not null references public.trips(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    primary key (trip_id, user_id)
);
create index if not exists trip_editors_user_idx on private.trip_editors(user_id);
create table if not exists private.purged_trips (id text primary key);

create or replace function private.is_trip_editor(p_id text)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select 1 from private.trip_editors where trip_id = p_id and user_id = (select auth.uid()));
$$;
revoke all on function private.is_trip_editor(text) from public, anon;
grant execute on function private.is_trip_editor(text) to authenticated;

drop policy if exists trips_read_all on public.trips;
drop policy if exists trips_read_members on public.trips;
create policy trips_read_members on public.trips for select to authenticated
    using (owner_id = (select auth.uid()) or (deleted_at is null and private.is_trip_editor(id)));
revoke all on public.trips from anon;
revoke execute on function public.save_trip(text,jsonb,integer), public.save_trip_v2(text,jsonb,integer),
    public.delete_trip(text), public.restore_trip(text) from public, anon, authenticated;

create or replace function public.save_member_trip(p_id text, p_payload jsonb, p_expected_revision integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
    trip_row public.trips%rowtype;
    next_revision integer;
begin
    if auth.uid() is null then raise exception 'trip_access_denied'; end if;
    perform pg_advisory_xact_lock(hashtextextended(p_id, 0));
    if exists (select 1 from private.purged_trips where id = p_id) then raise exception 'trip_access_denied'; end if;
    select * into trip_row from public.trips where id = p_id for update;
    if found and (trip_row.deleted_at is not null or
       (trip_row.owner_id <> auth.uid() and not private.is_trip_editor(p_id))) then
        raise exception 'trip_access_denied';
    end if;
    next_revision := public.save_trip_payload(p_id, p_payload, p_expected_revision);
    update public.trips set write_protocol = 2 where id = p_id;
    return next_revision;
end;
$$;

create or replace function public.manage_member_trip(p_id text, p_action text)
returns integer language plpgsql security definer set search_path = '' as $$
declare trip_row public.trips%rowtype;
begin
    if auth.uid() is null then raise exception 'trip_access_denied'; end if;
    perform pg_advisory_xact_lock(hashtextextended(p_id, 0));
    select * into trip_row from public.trips where id = p_id for update;
    if not found or trip_row.owner_id <> auth.uid() then raise exception 'trip_access_denied'; end if;
    if p_action = 'trash' then return public.delete_trip(p_id); end if;
    if p_action = 'restore' then return public.restore_trip(p_id); end if;
    if p_action = 'purge' and trip_row.deleted_at is not null then
        insert into private.purged_trips values (p_id) on conflict do nothing;
        delete from public.trips where id = p_id;
        return 0;
    end if;
    raise exception 'invalid_request';
end;
$$;

create or replace function public.trip_collaborators(p_id text)
returns table (user_id uuid, email text) language plpgsql security definer set search_path = '' as $$
begin
    if not exists (select 1 from public.trips where id = p_id and owner_id = auth.uid() and deleted_at is null) then
        raise exception 'trip_access_denied';
    end if;
    return query select u.id, u.email::text from private.trip_editors e join auth.users u on u.id = e.user_id
        where e.trip_id = p_id order by u.email;
end;
$$;

create or replace function public.invite_trip_editor(p_id text, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare editor uuid;
begin
    perform 1 from public.trips where id = p_id and owner_id = auth.uid() and deleted_at is null for update;
    if not found then raise exception 'trip_access_denied'; end if;
    select id into editor from auth.users where lower(email) = lower(btrim(p_email))
        and email_confirmed_at is not null and id <> auth.uid();
    if editor is null then raise exception 'trip_member_not_found'; end if;
    insert into private.trip_editors values (p_id, editor) on conflict do nothing;
end;
$$;

create or replace function public.remove_trip_editor(p_id text, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
    perform 1 from public.trips where id = p_id and owner_id = auth.uid() and deleted_at is null for update;
    if not found then raise exception 'trip_access_denied'; end if;
    delete from private.trip_editors where trip_id = p_id and user_id = p_user;
end;
$$;

revoke all on function public.save_member_trip(text,jsonb,integer), public.manage_member_trip(text,text),
    public.trip_collaborators(text), public.invite_trip_editor(text,text), public.remove_trip_editor(text,uuid)
    from public, anon, authenticated;
grant execute on function public.save_member_trip(text,jsonb,integer), public.manage_member_trip(text,text),
    public.trip_collaborators(text), public.invite_trip_editor(text,text), public.remove_trip_editor(text,uuid) to authenticated;;
