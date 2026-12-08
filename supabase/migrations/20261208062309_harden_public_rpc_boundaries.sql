-- Preserve the existing RPC names while keeping privileged implementations outside the Data API schema.
grant usage on schema private to authenticated;

alter function public.save_member_trip(text,jsonb,integer) set schema private;
revoke all on function private.save_member_trip(text,jsonb,integer) from public, anon, authenticated;
grant execute on function private.save_member_trip(text,jsonb,integer) to authenticated;

create function public.save_member_trip(p_id text, p_payload jsonb, p_expected_revision integer)
returns integer language sql security invoker set search_path = '' as $$
    select private.save_member_trip($1, $2, $3);
$$;
revoke all on function public.save_member_trip(text,jsonb,integer) from public, anon, authenticated;
grant execute on function public.save_member_trip(text,jsonb,integer) to authenticated;

alter function public.manage_member_trip(text,text) set schema private;
revoke all on function private.manage_member_trip(text,text) from public, anon, authenticated;
grant execute on function private.manage_member_trip(text,text) to authenticated;

create function public.manage_member_trip(p_id text, p_action text)
returns integer language sql security invoker set search_path = '' as $$
    select private.manage_member_trip($1, $2);
$$;
revoke all on function public.manage_member_trip(text,text) from public, anon, authenticated;
grant execute on function public.manage_member_trip(text,text) to authenticated;

alter function public.trip_collaborators(text) set schema private;
revoke all on function private.trip_collaborators(text) from public, anon, authenticated;
grant execute on function private.trip_collaborators(text) to authenticated;

create function public.trip_collaborators(p_id text)
returns table (user_id uuid, email text) language sql stable security invoker set search_path = '' as $$
    select * from private.trip_collaborators($1);
$$;
revoke all on function public.trip_collaborators(text) from public, anon, authenticated;
grant execute on function public.trip_collaborators(text) to authenticated;

alter function public.invite_trip_editor(text,text) set schema private;
revoke all on function private.invite_trip_editor(text,text) from public, anon, authenticated;
grant execute on function private.invite_trip_editor(text,text) to authenticated;

create function public.invite_trip_editor(p_id text, p_email text)
returns void language sql security invoker set search_path = '' as $$
    select private.invite_trip_editor($1, $2);
$$;
revoke all on function public.invite_trip_editor(text,text) from public, anon, authenticated;
grant execute on function public.invite_trip_editor(text,text) to authenticated;

alter function public.remove_trip_editor(text,uuid) set schema private;
revoke all on function private.remove_trip_editor(text,uuid) from public, anon, authenticated;
grant execute on function private.remove_trip_editor(text,uuid) to authenticated;

create function public.remove_trip_editor(p_id text, p_user uuid)
returns void language sql security invoker set search_path = '' as $$
    select private.remove_trip_editor($1, $2);
$$;
revoke all on function public.remove_trip_editor(text,uuid) from public, anon, authenticated;
grant execute on function public.remove_trip_editor(text,uuid) to authenticated;

alter function public.check_trip_invitee(text,text) set schema private;
revoke all on function private.check_trip_invitee(text,text) from public, anon, authenticated;
grant execute on function private.check_trip_invitee(text,text) to authenticated;

create function public.check_trip_invitee(p_id text, p_email text)
returns text language sql stable security invoker set search_path = '' as $$
    select private.check_trip_invitee($1, $2);
$$;
revoke all on function public.check_trip_invitee(text,text) from public, anon, authenticated;
grant execute on function public.check_trip_invitee(text,text) to authenticated;

alter function public.invite_trip_collaborator(text,text,text) set schema private;
revoke all on function private.invite_trip_collaborator(text,text,text) from public, anon, authenticated;
grant execute on function private.invite_trip_collaborator(text,text,text) to authenticated;

create function public.invite_trip_collaborator(p_id text, p_email text, p_role text)
returns void language sql security invoker set search_path = '' as $$
    select private.invite_trip_collaborator($1, $2, $3);
$$;
revoke all on function public.invite_trip_collaborator(text,text,text) from public, anon, authenticated;
grant execute on function public.invite_trip_collaborator(text,text,text) to authenticated;

alter function public.trip_collaborator_permissions(text) set schema private;
revoke all on function private.trip_collaborator_permissions(text) from public, anon, authenticated;
grant execute on function private.trip_collaborator_permissions(text) to authenticated;

create function public.trip_collaborator_permissions(p_id text)
returns table (user_id uuid, email text, role text) language sql stable security invoker set search_path = '' as $$
    select * from private.trip_collaborator_permissions($1);
$$;
revoke all on function public.trip_collaborator_permissions(text) from public, anon, authenticated;
grant execute on function public.trip_collaborator_permissions(text) to authenticated;

alter function public.change_trip_collaborator_role(text,uuid,text) set schema private;
revoke all on function private.change_trip_collaborator_role(text,uuid,text) from public, anon, authenticated;
grant execute on function private.change_trip_collaborator_role(text,uuid,text) to authenticated;

create function public.change_trip_collaborator_role(p_id text, p_user uuid, p_role text)
returns void language sql security invoker set search_path = '' as $$
    select private.change_trip_collaborator_role($1, $2, $3);
$$;
revoke all on function public.change_trip_collaborator_role(text,uuid,text) from public, anon, authenticated;
grant execute on function public.change_trip_collaborator_role(text,uuid,text) to authenticated;

alter function public.delete_catalog_region(text) set schema private;
revoke all on function private.delete_catalog_region(text) from public, anon, authenticated;
grant execute on function private.delete_catalog_region(text) to authenticated;

create function public.delete_catalog_region(region_id text)
returns void language sql security invoker set search_path = '' as $$
    select private.delete_catalog_region($1);
$$;
revoke all on function public.delete_catalog_region(text) from public, anon, authenticated;
grant execute on function public.delete_catalog_region(text) to authenticated;

-- The computed field uses the stored trip, including when the RPC receives a client-supplied row.
create function private.current_trip_access(p_id text)
returns text language sql stable security definer set search_path = '' as $$
    select case when t.owner_id = (select auth.uid()) then 'owner'
        when t.deleted_at is null then (select e.access_role from private.trip_editors e
            where e.trip_id = t.id and e.user_id = (select auth.uid())) end
    from public.trips t where t.id = p_id;
$$;
revoke all on function private.current_trip_access(text) from public, anon, authenticated;
grant execute on function private.current_trip_access(text) to authenticated;

create or replace function public.trip_access(trip public.trips)
returns text language sql stable security invoker set search_path = '' as $$
    select private.current_trip_access(trip.id);
$$;
revoke all on function public.trip_access(public.trips) from public, anon, authenticated;
grant execute on function public.trip_access(public.trips) to authenticated;
