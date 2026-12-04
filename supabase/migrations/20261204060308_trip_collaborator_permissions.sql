alter table private.trip_editors add column if not exists access_role text not null default 'editor'
    check (access_role in ('viewer', 'editor'));

create or replace function private.is_trip_editor(p_id text)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select from private.trip_editors where trip_id = p_id
        and user_id = (select auth.uid()) and access_role = 'editor');
$$;

create or replace function public.trip_access(trip public.trips)
returns text language sql stable security definer set search_path = '' as $$
    select case when trip.owner_id = (select auth.uid()) then 'owner'
        when trip.deleted_at is null then (select access_role from private.trip_editors
            where trip_id = trip.id and user_id = (select auth.uid())) end;
$$;
revoke all on function public.trip_access(public.trips) from public, anon, authenticated;
grant execute on function public.trip_access(public.trips) to authenticated;

create or replace function private.is_trip_collaborator(p_id text)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (select from private.trip_editors where trip_id = p_id and user_id = (select auth.uid()));
$$;
revoke all on function private.is_trip_collaborator(text) from public, anon, authenticated;
grant execute on function private.is_trip_collaborator(text) to authenticated;
alter policy trips_read_members on public.trips
    using (owner_id = (select auth.uid()) or (deleted_at is null and private.is_trip_collaborator(id)));

create or replace function private.trip_invitee(p_email text)
returns uuid language sql stable security definer set search_path = '' as $$
    select id from auth.users where lower(email) = lower(btrim(p_email))
        and email_confirmed_at is not null and id <> (select auth.uid())
        and (banned_until is null or banned_until <= now())
        and deleted_at is null and not is_anonymous;
$$;
revoke all on function private.trip_invitee(text) from public, anon, authenticated;

create or replace function public.check_trip_invitee(p_id text, p_email text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare invitee uuid;
begin
    if not exists (select from public.trips where id = p_id and owner_id = auth.uid() and deleted_at is null) then
        raise exception 'trip_access_denied';
    end if;
    invitee := private.trip_invitee(p_email);
    if invitee is null then return 'unavailable'; end if;
    if exists (select from private.trip_editors where trip_id = p_id and user_id = invitee) then return 'existing'; end if;
    return 'available';
end;
$$;

create or replace function public.invite_trip_collaborator(p_id text, p_email text, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare invitee uuid;
begin
    perform 1 from public.trips where id = p_id and owner_id = auth.uid() and deleted_at is null for update;
    if not found then raise exception 'trip_access_denied'; end if;
    if p_role is null or p_role not in ('viewer', 'editor') then raise exception 'invalid_request'; end if;
    invitee := private.trip_invitee(p_email);
    if invitee is null then raise exception 'trip_member_not_found'; end if;
    insert into private.trip_editors (trip_id, user_id, access_role) values (p_id, invitee, p_role) on conflict do nothing;
end;
$$;

create or replace function public.invite_trip_editor(p_id text, p_email text)
returns void language sql security definer set search_path = '' as $$
    select public.invite_trip_collaborator(p_id, p_email, 'editor');
$$;

create or replace function public.trip_collaborator_permissions(p_id text)
returns table (user_id uuid, email text, role text) language plpgsql stable security definer set search_path = '' as $$
begin
    if not exists (select from public.trips where id = p_id and owner_id = auth.uid() and deleted_at is null) then
        raise exception 'trip_access_denied';
    end if;
    return query select u.id, u.email::text, e.access_role from private.trip_editors e join auth.users u on u.id = e.user_id
        where e.trip_id = p_id order by u.email;
end;
$$;

create or replace function public.change_trip_collaborator_role(p_id text, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
    perform 1 from public.trips where id = p_id and owner_id = auth.uid() and deleted_at is null for update;
    if not found then raise exception 'trip_access_denied'; end if;
    if p_role is null or p_role not in ('viewer', 'editor') then raise exception 'invalid_request'; end if;
    update private.trip_editors set access_role = p_role where trip_id = p_id and user_id = p_user;
    if not found then raise exception 'trip_access_denied'; end if;
end;
$$;

revoke all on function public.check_trip_invitee(text,text), public.invite_trip_collaborator(text,text,text),
    public.trip_collaborator_permissions(text), public.change_trip_collaborator_role(text,uuid,text) from public, anon, authenticated;
grant execute on function public.check_trip_invitee(text,text), public.invite_trip_collaborator(text,text,text),
    public.trip_collaborator_permissions(text), public.change_trip_collaborator_role(text,uuid,text) to authenticated;
