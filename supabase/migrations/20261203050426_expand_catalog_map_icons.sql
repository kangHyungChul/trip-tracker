alter table public.catalog_places
    drop constraint catalog_places_icon_check,
    add constraint catalog_places_icon_check check (icon is null or icon in (
        'hotel','shopping','restaurant','cafe','sightseeing','airport','subway','train','bus','parking','ferry',
        'rest','hospital','car','fuel','beach','mountain','park','museum','activity','luggage','other',
        'hotSpring','temple','arcade','convenience','tram'
    ));

alter table public.catalog_place_drafts
    drop constraint catalog_place_drafts_icon_check,
    add constraint catalog_place_drafts_icon_check check (icon is null or icon in (
        'hotel','shopping','restaurant','cafe','sightseeing','airport','subway','train','bus','parking','ferry',
        'rest','hospital','car','fuel','beach','mountain','park','museum','activity','luggage','other',
        'hotSpring','temple','arcade','convenience','tram'
    ));
