update public.catalog_place_drafts
set hours = regexp_replace(hours, '^기존 여행 기록([[:blank:]]*·[[:blank:]]*|$)', '')
where hours ~ '^기존 여행 기록([[:blank:]]*·|$)';

update public.catalog_places
set hours = regexp_replace(hours, '^기존 여행 기록([[:blank:]]*·[[:blank:]]*|$)', '')
where hours ~ '^기존 여행 기록([[:blank:]]*·|$)';

update public.catalog_place_drafts
set review_note = regexp_replace(review_note,
    '^(하코다테|가고시마)[[:blank:]]*·[[:blank:]]*기존 여행 자료([[:blank:]]*\r?\n|[[:blank:]]*$)', '')
where review_note ~ '^(하코다테|가고시마)[[:blank:]]*·[[:blank:]]*기존 여행 자료([[:blank:]]*\r?\n|[[:blank:]]*$)';

update public.catalog_place_drafts
set review_note = regexp_replace(review_note, '^여행 JSON 가져오기[[:blank:]]*·[^\n]*(\n|$)', '')
where review_note ~ '^여행 JSON 가져오기[[:blank:]]*·';
