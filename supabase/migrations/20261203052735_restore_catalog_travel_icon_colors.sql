with source as (
    select s->>'title' name, s->>'icon' icon, lower(s->>'iconColor') color, (s->>'lat')::double precision lat, (s->>'lng')::double precision lng
    from public.trips t
    cross join lateral jsonb_array_elements(t.payload->'days') d
    cross join lateral jsonb_array_elements(d->'stops') s
    where jsonb_typeof(s->'lat')='number' and jsonb_typeof(s->'lng')='number'
    union all
    select c->>'name', c->>'category', lower(c->>'iconColor'), (c->>'lat')::double precision, (c->>'lng')::double precision
    from public.trips t
    cross join lateral jsonb_array_elements(t.payload->'candidates') c
    where jsonb_typeof(c->'lat')='number' and jsonb_typeof(c->'lng')='number'
), matches as (
    select p.id, min(s.color) color, count(distinct s.color) color_count, p.lat, p.lng
    from public.catalog_place_drafts p join source s
    on lower(btrim(p.name))=lower(btrim(s.name)) and abs(p.lat-s.lat)<=0.001 and abs(p.lng-s.lng)<=0.001
    where s.color ~ '^#[0-9a-f]{6}$'
    group by p.id
), updated_drafts as (
    update public.catalog_place_drafts p
    set icon_color=m.color
    from matches m
    where p.id=m.id and p.icon_color is null and m.color_count=1
    returning p.id
)
update public.catalog_places p
set icon_color=m.color
from matches m
where p.id=m.id and p.icon_color is null and m.color_count=1
    and abs(p.lat-m.lat)<=0.001 and abs(p.lng-m.lng)<=0.001;
