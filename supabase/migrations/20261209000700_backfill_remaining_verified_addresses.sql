begin;
alter table public.catalog_place_drafts disable trigger catalog_keep_merged_source;
with verified(id, lat, lng, address) as (values
    ('c18e4a15-4e81-30dc-0f1e-da3189535068'::uuid, 41.771789::double precision, 140.727227::double precision, '北海道函館市若松町7-17'),
    ('b18c2c0b-7f3d-52ac-ceb3-5e2f7b91757e'::uuid, 31.589238::double precision, 130.555969::double precision, '鹿児島県鹿児島市千日町5-8'),
    ('54118bc9-a309-31f2-8e8c-57c85d8f4a70'::uuid, 41.759416::double precision, 140.704495::double precision, '北海道函館市函館山 函館山展望台2F'),
    ('7d97f9f1-22ab-68d5-2cf0-4f4983d96af3'::uuid, 41.763649::double precision, 140.714306::double precision, '北海道函館市元町30-3'),
    ('76adbe0e-4312-c9af-5912-92c6714bdfe9'::uuid, 41.795071::double precision, 140.753754::double precision, '北海道函館市五稜郭町29-18'),
    ('4bdcc470-1ca2-2000-c17c-8b38d2a2d6d4'::uuid, 41.772409::double precision, 140.729402::double precision, '北海道函館市若松町18-2 キタニビル'),
    ('f9913f40-7220-80b7-0afa-834f739ec146'::uuid, 31.80167::double precision, 130.715678::double precision, '鹿児島県霧島市溝辺町麓822 鹿児島空港国内線ターミナル2F'),
    ('a4789ab4-9c5b-224e-1eee-28fc664afaa6'::uuid, 41.784832::double precision, 140.789178::double precision, '北海道函館市湯川町2-38-18'),
    ('057dd6f9-53fc-c746-f08a-6967462db52b'::uuid, 41.796881::double precision, 140.756114::double precision, '北海道函館市五稜郭町44'),
    ('1c6b2a92-fd72-9682-3957-e18f27762f63'::uuid, 41.763981::double precision, 140.714283::double precision, '北海道函館市元町・末広町'),
    ('d7536db6-f667-7c6b-7434-ab0b1b2d6b4a'::uuid, 41.772291::double precision, 140.725198::double precision, '北海道函館市若松町9-19'),
    ('76c7e230-c3cb-9e11-949d-6cbf07edaf30'::uuid, 41.782206::double precision, 140.791042::double precision, '北海道函館市湯川町2-28-1'),
    ('f4ea589f-4f70-c8f3-8a4c-3c41ed98a844'::uuid, 41.764397::double precision, 140.719484::double precision, '北海道函館市末広町 十字街電停'),
    ('c5686cc6-963e-d848-3e58-9b2af7de86d0'::uuid, 41.763901::double precision, 140.711804::double precision, '北海道函館市末広町 八幡坂'),
    ('1c1f809a-eab0-0208-eb51-a938d461ce54'::uuid, 41.75946::double precision, 140.704652::double precision, '北海道函館市函館山 山頂展望台'),
    ('b18f9a78-16e5-47ed-a924-316a419d0d78'::uuid, 41.773269::double precision, 140.727699::double precision, '北海道函館市若松町12-13'),
    ('b1a84e11-bbd1-d745-b551-d4b1e97c1720'::uuid, 41.773269::double precision, 140.727699::double precision, '北海道函館市若松町12-13'),
    ('79dea9c0-d24c-5316-5df1-4ee6b4fd998f'::uuid, 41.771862::double precision, 140.732383::double precision, '北海道函館市松風町10-15')
), drafts as (
    update public.catalog_place_drafts p set address = v.address
    from verified v where p.id = v.id and p.lat = v.lat and p.lng = v.lng and btrim(p.address) = ''
    returning p.id
)
update public.catalog_places p set address = v.address
from verified v where p.id = v.id and p.lat = v.lat and p.lng = v.lng and btrim(p.address) = '';
alter table public.catalog_place_drafts enable trigger catalog_keep_merged_source;
commit;
