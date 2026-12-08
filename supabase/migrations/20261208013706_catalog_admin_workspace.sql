create function private.require_catalog_admin()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
    if not exists (select from public.member_roles where user_id = (select auth.uid()) and role = 'admin') then
        raise exception 'catalog_admin_required';
    end if;
end;
$$;
-- Keep closure on direct publish, including older clients and newly published drafts.
create or replace function private.reject_trashed_catalog_publication()
returns trigger language plpgsql security definer set search_path = '' as $$
declare draft public.catalog_place_drafts;
begin
    select * into draft from public.catalog_place_drafts where id = new.id for share;
    if not found or draft.trashed_at is not null then raise exception 'catalog_place_unavailable'; end if;
    new.closed_at := draft.closed_at;
    return new;
end;
$$;

alter table public.catalog_place_drafts add column merged_into uuid;
create table private.catalog_place_merges (
    source_id uuid primary key, target_id uuid not null,
    actor_id uuid not null, merged_at timestamptz not null default now(),
    source_name text not null, target_name text not null
);
create index catalog_place_merges_target_idx on private.catalog_place_merges(target_id);

create function private.relink_merged_catalog_place(payload jsonb, source_id uuid, target_id uuid)
returns jsonb language sql immutable set search_path = '' as $$
    with affected as materialized (select * from private.catalog_trip_items(payload, source_id)),
    marker as (select jsonb_build_object('catalogPlaceId', target_id, 'catalogKeepPosition', true) as value),
    candidates as (
        select jsonb_agg(case when c->>'id' in (select item_id from affected where kind = 'candidate')
            then c || marker.value else c end order by ord) as items
        from jsonb_array_elements(coalesce(nullif(payload->'candidates', 'null'), '[]')) with ordinality as source(c, ord)
        cross join marker
    ),
    days as (
        select jsonb_agg(jsonb_set(d, '{stops}', coalesce((
            select jsonb_agg(case when s->>'id' in (select item_id from affected where kind = 'stop')
                then s || marker.value else s end order by stop_ord)
            from jsonb_array_elements(coalesce(d->'stops', '[]')) with ordinality as stops(s, stop_ord)
            cross join marker
        ), '[]')) order by day_ord) as items
        from jsonb_array_elements(coalesce(payload->'days', '[]')) with ordinality as source(d, day_ord)
    )
    select case when not exists (select from affected) then payload else
        jsonb_set(payload, '{days}', coalesce(days.items, '[]'))
        || case when payload ? 'candidates' then jsonb_build_object('candidates', coalesce(candidates.items, '[]'))
                else '{}'::jsonb end end
    from candidates cross join days;
$$;
revoke all on function private.relink_merged_catalog_place(jsonb,uuid,uuid) from public, anon, authenticated;

create or replace function private.detach_purged_catalog_places()
returns trigger language plpgsql security definer set search_path = '' as $$
declare merged record; removed_id uuid;
begin
    for merged in select source_id, target_id from private.catalog_place_merges loop
        new.payload := private.relink_merged_catalog_place(new.payload, merged.source_id, merged.target_id);
    end loop;
    for removed_id in select place_id from private.catalog_place_tombstones loop
        new.payload := private.detach_catalog_trip_place(new.payload, removed_id);
    end loop;
    return new;
end;
$$;

create function private.protect_merged_catalog_source()
returns trigger language plpgsql set search_path = '' as $$
begin
    if old.merged_into is not null then raise exception 'catalog_merge_source_archived'; end if;
    if tg_op = 'DELETE' then return old; end if;
    return new;
end;
$$;
revoke all on function private.protect_merged_catalog_source() from public, anon, authenticated;
create trigger catalog_keep_merged_source
before update or delete on public.catalog_place_drafts for each row execute function private.protect_merged_catalog_source();

create function private.merge_catalog_places(p_source uuid, p_target uuid, p_expected jsonb, p_patch jsonb, p_before jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare source_place public.catalog_place_drafts; target_place public.catalog_place_drafts; key text;
begin
    perform private.require_catalog_admin();
    if p_source is null or p_target is null or p_source = p_target or jsonb_typeof(p_patch) is distinct from 'object'
       or p_patch ?| array['name','image_paths'] then raise exception 'invalid_catalog_merge'; end if;

    perform from public.catalog_place_drafts where id in (p_source,p_target) order by id for update;
    select * into source_place from public.catalog_place_drafts where id = p_source and trashed_at is null;
    select * into target_place from public.catalog_place_drafts where id = p_target and trashed_at is null;
    if source_place.id is null or target_place.id is null then raise exception 'catalog_place_missing'; end if;
    if exists (select from public.catalog_places where id = p_source) and not exists
       (select from public.catalog_places where id = p_target and closed_at is null) then
        raise exception 'catalog_merge_target_must_be_public';
    end if;

    lock table public.trips in share row exclusive mode;
    if private.catalog_place_usage(p_source) is distinct from p_expected then raise exception 'catalog_place_usage_changed'; end if;
    if p_patch <> '{}'::jsonb then
        for key in select jsonb_object_keys(p_patch) loop
            if (to_jsonb(source_place)->key) is distinct from (p_patch->key) then raise exception 'catalog_import_conflict'; end if;
        end loop;
        perform private.apply_catalog_import(gen_random_uuid(), p_target, p_patch, p_before, false);
    end if;

    insert into public.saved_catalog_places (user_id, place_id)
        select user_id, p_target from public.saved_catalog_places where place_id = p_source
        on conflict do nothing;
    delete from public.saved_catalog_places where place_id = p_source;
    update private.catalog_place_merges set target_id = p_target where target_id = p_source;
    insert into private.catalog_place_merges (source_id,target_id,actor_id,source_name,target_name)
        values (p_source,p_target,auth.uid(),source_place.name,target_place.name);
    update public.trips t set payload = private.relink_merged_catalog_place(t.payload,p_source,p_target),
        revision = revision + 1, updated_at = now()
        where exists (select from private.catalog_trip_items(t.payload,p_source));
    perform private.manage_catalog_place_trash(p_source,'trash',null);
    update public.catalog_place_drafts set merged_into = p_target where id = p_source;
end;
$$;
create function private.apply_catalog_import(p_batch uuid, p_id uuid, p_patch jsonb, p_before jsonb, p_publish_coords boolean)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
    current_place public.catalog_place_drafts;
    next_place public.catalog_place_drafts;
    changes jsonb;
    previous jsonb;
    key text;
    old_live jsonb;
    new_live jsonb;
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
        if p_publish_coords and (p_patch - 'lat' - 'lng') = '{}'::jsonb then
            select jsonb_build_object('lat', lat, 'lng', lng) into old_live from public.catalog_places where id = p_id for update;
            update public.catalog_places set lat = next_place.lat, lng = next_place.lng where id = p_id
                returning jsonb_build_object('lat',lat,'lng',lng) into new_live;
        end if;
        select jsonb_object_agg(k, to_jsonb(current_place)->k) into previous from jsonb_object_keys(p_patch) as keys(k);
    end if;
    select jsonb_object_agg(k, to_jsonb(next_place)->k) into changes from jsonb_object_keys(p_patch) as keys(k);
    insert into private.catalog_import_history (batch_id, place_id, actor_id, before_fields, after_fields, live_before, live_after)
        values (p_batch, p_id, auth.uid(), previous, changes, old_live, new_live);
    return p_id;
end;
$$;
revoke all on function private.apply_catalog_import(uuid,uuid,jsonb,jsonb,boolean) from public, anon, authenticated;

create or replace function private.apply_catalog_import(p_batch uuid, p_id uuid, p_patch jsonb, p_before jsonb)
returns uuid language sql security definer set search_path = '' as $$
    select private.apply_catalog_import(p_batch,p_id,p_patch,p_before,true);
$$;

create function private.undo_catalog_import(p_history bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
    history private.catalog_import_history;
    draft public.catalog_place_drafts;
    live_coords jsonb;
    impact jsonb;
begin
    perform private.require_catalog_admin();
    select * into history from private.catalog_import_history where id = p_history for update;
    if not found or history.undone_at is not null then raise exception 'catalog_history_unavailable'; end if;
    select * into draft from public.catalog_place_drafts where id = history.place_id and trashed_at is null for update;
    if not found then raise exception 'catalog_import_conflict'; end if;
    if exists (select from private.catalog_import_history newer
        where newer.place_id = history.place_id and newer.id > history.id and newer.undone_at is null) then
        raise exception 'catalog_import_conflict';
    end if;
    select jsonb_build_object('lat',lat,'lng',lng) into live_coords from public.catalog_places where id = history.place_id for update;
    if history.before_fields is null then
        if live_coords is not null or exists (
            select from jsonb_each(to_jsonb(draft) - 'id' - 'trashed_at' - 'closed_at' - 'merged_into') f
            where f.value not in ('null','[]','{}','""') and (history.after_fields->f.key) is distinct from f.value
        ) then raise exception 'catalog_import_conflict'; end if;
        lock table public.trips in share row exclusive mode;
        impact := private.catalog_place_usage(history.place_id);
        if (impact->>'trips')::integer + (impact->>'bookmarks')::integer > 0 then raise exception 'catalog_import_conflict'; end if;
        perform private.manage_catalog_place_trash(history.place_id,'trash',null);
    else
        if history.live_after is not null and live_coords is distinct from history.live_after then raise exception 'catalog_import_conflict'; end if;
        if history.live_after is null and live_coords is not null and (history.after_fields - 'lat' - 'lng') = '{}'::jsonb then
            raise exception 'catalog_history_live_snapshot_missing';
        end if;
        perform private.apply_catalog_import(gen_random_uuid(), history.place_id, history.before_fields, history.after_fields, false);
        if history.live_before is not null then
            update public.catalog_places set lat = (history.live_before->>'lat')::double precision,
                lng = (history.live_before->>'lng')::double precision where id = history.place_id;
        end if;
    end if;
    update private.catalog_import_history set undone_at = now(), undone_by = auth.uid() where id = p_history;
end;
$$;
revoke all on function private.undo_catalog_import(bigint) from public, anon, authenticated;
grant execute on function private.undo_catalog_import(bigint) to authenticated;
create function public.undo_catalog_import(p_history bigint)
returns void language sql security invoker set search_path = '' as $$
    select private.undo_catalog_import(p_history);
$$;
revoke all on function public.undo_catalog_import(bigint) from public, anon, authenticated;
grant execute on function public.undo_catalog_import(bigint) to authenticated;
revoke all on function private.merge_catalog_places(uuid,uuid,jsonb,jsonb,jsonb) from public, anon, authenticated;
grant execute on function private.merge_catalog_places(uuid,uuid,jsonb,jsonb,jsonb) to authenticated;
create function public.merge_catalog_places(p_source uuid, p_target uuid, p_expected jsonb, p_patch jsonb, p_before jsonb)
returns void language sql security invoker set search_path = '' as $$
    select private.merge_catalog_places(p_source,p_target,p_expected,p_patch,p_before);
$$;
revoke all on function public.merge_catalog_places(uuid,uuid,jsonb,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.merge_catalog_places(uuid,uuid,jsonb,jsonb,jsonb) to authenticated;
revoke all on function private.require_catalog_admin() from public, anon, authenticated;

alter table public.catalog_place_drafts add column closed_at timestamptz;
alter table public.catalog_places add column closed_at timestamptz;
alter table private.catalog_import_history add column undone_at timestamptz, add column undone_by uuid;
alter table private.catalog_import_history add column live_before jsonb, add column live_after jsonb;

create table private.catalog_member_role_history (
    id bigint generated always as identity primary key,
    member_id uuid not null, actor_id uuid not null,
    old_role public.member_role not null, new_role public.member_role not null,
    changed_at timestamptz not null default now()
);

create table private.catalog_place_reports (
    id uuid primary key default gen_random_uuid(),
    place_id uuid not null, place_name text not null, reporter_id uuid not null,
    reason text not null check (reason in ('location','closed','hours','other')),
    note text not null check (char_length(note) <= 500),
    status text not null default 'open' check (status in ('open','resolved','dismissed')),
    created_at timestamptz not null default now(), resolved_at timestamptz, resolved_by uuid
);
create index catalog_place_reports_open_idx on private.catalog_place_reports (created_at desc) where status = 'open';
create unique index catalog_place_reports_one_open_idx on private.catalog_place_reports (reporter_id, place_id, reason) where status = 'open';

create table private.catalog_import_failures (
    place_id uuid primary key, actor_id uuid not null, reason text not null,
    created_at timestamptz not null default now()
);

create function private.submit_catalog_place_report(p_id uuid, p_reason text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
begin
    if auth.uid() is null then raise exception 'catalog_sign_in_required'; end if;
    insert into private.catalog_place_reports (place_id, place_name, reporter_id, reason, note)
        select p.id, p.name, auth.uid(), p_reason, btrim(coalesce(p_note, ''))
        from public.catalog_places p where p.id = p_id
        on conflict (reporter_id, place_id, reason) where status = 'open' do nothing;
end;
$$;
revoke all on function private.submit_catalog_place_report(uuid,text,text) from public, anon, authenticated;
grant execute on function private.submit_catalog_place_report(uuid,text,text) to authenticated;
create function public.submit_catalog_place_report(p_id uuid, p_reason text, p_note text)
returns void language sql security invoker set search_path = '' as $$
    select private.submit_catalog_place_report(p_id, p_reason, p_note);
$$;
revoke all on function public.submit_catalog_place_report(uuid,text,text) from public, anon, authenticated;
grant execute on function public.submit_catalog_place_report(uuid,text,text) to authenticated;

create function private.admin_catalog_workspace(p_action text, p_id uuid, p_value text, p_cursor bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
    old_role public.member_role;
    changed_at timestamptz;
    report private.catalog_place_reports;
    result jsonb;
begin
    perform private.require_catalog_admin();
    case p_action
    when 'summary' then
        return jsonb_build_object('reports', (select count(*) from private.catalog_place_reports where status = 'open'),
            'history', (select count(*) from private.catalog_import_history where undone_at is null),
            'failures', (select count(*) from private.catalog_import_failures));
    when 'record-failure' then
        if p_id is null or p_value is null then raise exception 'invalid_catalog_admin_action'; end if;
        insert into private.catalog_import_failures (place_id,actor_id,reason) values (p_id,auth.uid(),left(p_value,400))
        on conflict (place_id) do update set actor_id = excluded.actor_id, reason = excluded.reason, created_at = now();
    when 'failures' then
        select coalesce(jsonb_agg(to_jsonb(f)), '[]') into result from (
            select f.place_id, coalesce(d.name, f.place_id::text) as place_name, f.reason, f.created_at
            from private.catalog_import_failures f left join public.catalog_place_drafts d on d.id = f.place_id
            order by f.created_at desc limit 50
        ) f;
        return result;
    when 'dismiss-failure' then
        delete from private.catalog_import_failures where place_id = p_id;
    when 'members' then
        select coalesce(jsonb_agg(to_jsonb(m)), '[]') into result from (
            select r.user_id, u.email, r.role, u.email_confirmed_at is not null as confirmed
            from public.member_roles r join auth.users u on u.id = r.user_id
            where p_value is null or strpos(lower(coalesce(u.email, '')), lower(btrim(p_value))) > 0
            order by r.role = 'admin' desc, u.email nulls last, u.id limit 100
        ) m;
        return result;
    when 'role' then
        if p_value not in ('member','admin') or p_value is null then raise exception 'invalid_catalog_admin_action'; end if;
        lock table public.member_roles in share row exclusive mode;
        perform private.require_catalog_admin();
        select role into old_role from public.member_roles where user_id = p_id for update;
        if not found then raise exception 'catalog_member_missing'; end if;
        if old_role::text = p_value then return '{}'::jsonb; end if;
        if p_value = 'member' and not exists (select from public.member_roles where role = 'admin' and user_id <> p_id) then
            raise exception 'catalog_last_admin';
        end if;
        update public.member_roles set role = p_value::public.member_role where user_id = p_id;
        insert into private.catalog_member_role_history (member_id, actor_id, old_role, new_role)
            values (p_id, auth.uid(), old_role, p_value::public.member_role);
    when 'reports' then
        select coalesce(jsonb_agg(to_jsonb(r)), '[]') into result from (
            select id, place_id, place_name, reason, note, status, created_at
            from private.catalog_place_reports where status = coalesce(p_value, 'open')
            order by created_at desc, id limit 100
        ) r;
        return result;
    when 'resolve-report' then
        if p_value not in ('resolved','dismissed') or p_value is null then raise exception 'invalid_catalog_admin_action'; end if;
        update private.catalog_place_reports set status = p_value, resolved_by = auth.uid(), resolved_at = now()
        where id = p_id and status = 'open' returning * into report;
        if not found then raise exception 'catalog_report_already_processed'; end if;
    when 'closure' then
        if p_value not in ('closed','open') or p_value is null then raise exception 'invalid_catalog_admin_action'; end if;
        changed_at := case when p_value = 'closed' then now() else null end;
        update public.catalog_place_drafts set closed_at = changed_at where id = p_id and trashed_at is null;
        if not found then raise exception 'catalog_place_missing'; end if;
        update public.catalog_places set closed_at = changed_at where id = p_id;
    when 'publication' then
        if p_value not in ('published','draft') or p_value is null then raise exception 'invalid_catalog_admin_action'; end if;
        perform from public.catalog_place_drafts where id = p_id and trashed_at is null for update;
        if not found then raise exception 'catalog_place_missing'; end if;
        if p_value = 'published' then
            perform public.publish_catalog_place(p_id);
            update public.catalog_places p set closed_at = d.closed_at
                from public.catalog_place_drafts d where p.id = p_id and d.id = p.id;
        else delete from public.catalog_places where id = p_id;
        end if;
    when 'history' then
        select coalesce(jsonb_agg(to_jsonb(h)), '[]') into result from (
            select h.id, h.batch_id, h.place_id, coalesce(d.name,h.after_fields->>'name',h.place_id::text) as place_name,
                   u.email as actor, h.created_at, h.before_fields, h.after_fields, h.undone_at
            from private.catalog_import_history h left join public.catalog_place_drafts d on d.id = h.place_id
            left join auth.users u on u.id = h.actor_id
            where p_cursor is null or h.id < p_cursor
            order by h.id desc limit 50
        ) h;
        return result;
    else raise exception 'invalid_catalog_admin_action';
    end case;
    return '{}'::jsonb;
end;
$$;
revoke all on function private.admin_catalog_workspace(text,uuid,text,bigint) from public, anon, authenticated;
grant execute on function private.admin_catalog_workspace(text,uuid,text,bigint) to authenticated;

create function public.admin_catalog_workspace(p_action text, p_id uuid default null, p_value text default null, p_cursor bigint default null)
returns jsonb language sql security invoker set search_path = '' as $$
    select private.admin_catalog_workspace(p_action, p_id, p_value, p_cursor);
$$;
revoke all on function public.admin_catalog_workspace(text,uuid,text,bigint) from public, anon, authenticated;
grant execute on function public.admin_catalog_workspace(text,uuid,text,bigint) to authenticated;

-- Keep closed rows available to existing bookmarks and linked trips, and remove them from search.
do $$
declare
    target regprocedure;
    definition text;
begin
    foreach target in array array[
        'public.search_catalog_places(text,text,double precision,double precision,double precision,double precision,double precision,double precision,integer)'::regprocedure,
        'public.search_catalog_places_filtered(text,text,double precision,double precision,double precision,double precision,double precision,double precision,integer,text,text)'::regprocedure,
        'public.search_catalog_places_in_region(text,text,text,text)'::regprocedure
    ] loop
        definition := pg_get_functiondef(target);
        if position('from public.catalog_places p' in definition) = 0 then raise exception 'catalog_search_definition_changed'; end if;
        execute replace(definition, 'from public.catalog_places p',
            'from public.catalog_places p join lateral (select true where p.closed_at is null) active_catalog on true');
    end loop;
end;
$$;
