alter type public.member_role add value if not exists 'super_admin';

-- Compare the new label as text so the migration can run in a single transaction.
do $$
declare
    target regprocedure;
    definition text;
    policy record;
    old_condition constant text := 'member_roles.role = ''admin''::member_role';
    new_condition constant text := 'member_roles.role::text in (''admin'', ''super_admin'')';
begin
    foreach target in array array[
        'private.require_catalog_admin()'::regprocedure,
        'private.manage_catalog_place_trash(uuid,text,jsonb)'::regprocedure,
        'private.apply_catalog_import(uuid,uuid,jsonb,jsonb,boolean)'::regprocedure,
        'public.delete_catalog_region(text)'::regprocedure
    ] loop
        definition := pg_get_functiondef(target);
        if position('role = ''admin''' in definition) = 0 then raise exception 'Unexpected catalog authorization in %', target; end if;
        execute replace(definition, 'role = ''admin''', 'role::text in (''admin'', ''super_admin'')');
    end loop;

    for policy in select * from pg_policies where policyname in (
        'Admin manages catalog drafts', 'Admin manages published catalog',
        'Admins add catalog regions', 'Admins rename catalog regions',
        'Catalog admins read place images', 'Catalog admins upload place images'
    ) loop
        if position(old_condition in coalesce(policy.qual, '') || coalesce(policy.with_check, '')) = 0 then
            raise exception 'Unexpected catalog policy %', policy.policyname;
        end if;
        execute format('alter policy %I on %I.%I%s%s', policy.policyname, policy.schemaname, policy.tablename,
            case when policy.qual is null then '' else ' using (' || replace(policy.qual, old_condition, new_condition) || ')' end,
            case when policy.with_check is null then '' else ' with check (' || replace(policy.with_check, old_condition, new_condition) || ')' end);
    end loop;

    target := 'private.admin_catalog_workspace(text,uuid,text,bigint)'::regprocedure;
    definition := pg_get_functiondef(target);
    if position('select role into old_role' in definition) = 0 or position('if old_role::text = p_value' in definition) = 0 then
        raise exception 'Unexpected membership update definition';
    end if;
    definition := replace(definition, 'select role into old_role', $check$
        if not exists (select from public.member_roles where user_id = (select auth.uid()) and role::text = 'super_admin') then
            raise exception 'catalog_super_admin_required';
        end if;
        select role into old_role$check$);
    definition := replace(definition, 'if old_role::text = p_value', $check$
        if old_role::text = 'super_admin' then raise exception 'catalog_super_admin_locked'; end if;
        if old_role::text = p_value$check$);
    definition := replace(definition, 'where role = ''admin'' and user_id', 'where role::text in (''admin'', ''super_admin'') and user_id');
    definition := replace(definition, 'order by r.role = ''admin'' desc', 'order by r.role desc');
    execute definition;
end;
$$;
