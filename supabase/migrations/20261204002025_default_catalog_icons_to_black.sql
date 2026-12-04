-- Reset existing catalog marker backgrounds and default new places to black.
alter table public.catalog_place_drafts alter column icon_color set default '#000000';
alter table public.catalog_places alter column icon_color set default '#000000';

update public.catalog_place_drafts set icon_color = '#000000' where icon_color is distinct from '#000000';
update public.catalog_places set icon_color = '#000000' where icon_color is distinct from '#000000';
