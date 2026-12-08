with verified(id, maps_url, address) as (values
    ('861925bf-767a-3182-f6ec-3527d08d5898'::uuid, 'https://www.google.com/maps?cid=7582312371067416255', '日本、〒040-0065 北海道函館市豊川町１１−５'),
    ('a7842f3a-5ee6-cd94-3e7f-ee28b5f0d3d1'::uuid, 'https://www.google.com/maps?cid=8076450827456961759', '日本、〒892-0814 鹿児島県鹿児島市本港新町４−１'),
    ('c86d88b3-07a6-c131-03c9-fe3b1b6b1b5b'::uuid, 'https://www.google.com/maps?cid=16678042984629124523', '日本、〒040-0063 北海道函館市若松町９−１９'),
    ('f10868e0-9a79-4a70-94fb-ec67ec359225'::uuid, 'https://www.google.com/maps?cid=17087133967089177241', '日本、〒040-0011 北海道函館市本町１１−１ 大島ビル 1F左'),
    ('18df0ed1-c504-7b4a-ac81-bda770fe5a75'::uuid, 'https://www.google.com/maps?cid=6813862604622180382', '日本、〒041-0812 北海道函館市昭和１丁目２９−６')
), drafts as (
    update public.catalog_place_drafts d set address = v.address
    from verified v where d.id = v.id and d.google_maps_url = v.maps_url and btrim(d.address) = ''
    returning d.id
)
update public.catalog_places p set address = v.address
from verified v where p.id = v.id and p.google_maps_url = v.maps_url and btrim(p.address) = '';
