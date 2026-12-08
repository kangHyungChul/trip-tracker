-- These two API results match the catalog name and pin to six decimal places.
-- One catalog entry has no saved URL; the other has a different Maps CID.
with verified(id, lat, lng, address) as (values
    ('288bb265-0cb8-9a53-7d4e-4d0ae8cf681f'::uuid, 31.590966::double precision, 130.554838::double precision, '日本、〒892-0842 鹿児島県鹿児島市東千石町１７−４'),
    ('d599da32-e15d-a4f7-e474-d6d04e808c48'::uuid, 41.763124::double precision, 140.714811::double precision, '日本、〒040-0054 北海道函館市元町 二十間坂')
), drafts as (
    update public.catalog_place_drafts d set address = v.address
    from verified v where d.id = v.id and d.lat = v.lat and d.lng = v.lng and btrim(d.address) = ''
    returning d.id
)
update public.catalog_places p set address = v.address
from verified v where p.id = v.id and p.lat = v.lat and p.lng = v.lng and btrim(p.address) = '';
