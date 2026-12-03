-- Match the public marker to its saved admin color without publishing other draft changes.
update public.catalog_places as published
set icon_color = draft.icon_color
from public.catalog_place_drafts as draft
where published.id = draft.id
  and published.icon_color is distinct from draft.icon_color;
