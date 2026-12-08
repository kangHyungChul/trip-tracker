begin;
alter table public.catalog_place_drafts disable trigger catalog_keep_merged_source;
with verified(id, lat, lng, address) as (values
    ('3b43b2b5-81e2-ca6f-c46a-a2dab53152ef'::uuid, 31.249159::double precision, 130.548893::double precision, '鹿児島県指宿市池田5123-7'),
    ('82af0c5c-a3c0-d6bd-3f8d-7bdb84b855b4'::uuid, 41.813434::double precision, 140.756095::double precision, '北海道函館市美原1-7-1 MEGAドン・キホーテ函館店2F'),
    ('3c851d11-ab5c-b83a-600b-7ba97eb2804a'::uuid, 41.813547::double precision, 140.756224::double precision, '北海道函館市美原1-7-1'),
    ('7559e83e-fcb3-d5bb-1864-57682cd72022'::uuid, 31.239298::double precision, 130.642108::double precision, '鹿児島県指宿市大牟礼1-1-13'),
    ('f3e9a393-4751-badb-816e-d675f5b51406'::uuid, 31.80393::double precision, 130.713622::double precision, '鹿児島県霧島市溝辺町麓822 鹿児島空港国際線ターミナル'),
    ('8837e62d-6d02-c0b2-2a65-6f4eee9e362d'::uuid, 31.596454::double precision, 130.56282::double precision, '鹿児島県鹿児島市本港新町4-1'),
    ('3c6f2285-eefe-15ca-63fa-382f15da693a'::uuid, 41.818335::double precision, 140.741501::double precision, '北海道函館市昭和1-29-2'),
    ('514296ef-da0c-8308-52e6-75a872f1ecb7'::uuid, 41.79467::double precision, 140.75402::double precision, '北海道函館市五稜郭町43-9 五稜郭タワー'),
    ('0ea5e79a-85a5-7d58-834d-add166f210e0'::uuid, 31.59111::double precision, 130.554199::double precision, '鹿児島県鹿児島市東千石町11-19'),
    ('4f2b26c4-08e1-4089-d14e-7ab99b741e4a'::uuid, 41.794812::double precision, 140.753954::double precision, '北海道函館市五稜郭町43-9 五稜郭タワー2F'),
    ('4ad16520-304c-464c-d1de-d5205dca8141'::uuid, 41.765022::double precision, 140.708935::double precision, '北海道函館市元町11-13'),
    ('9fa36756-c05d-e6ff-5936-b35a8845fc80'::uuid, 31.584558::double precision, 130.706257::double precision, '鹿児島県鹿児島市黒神町647'),
    ('55bc8c9c-b8df-454e-1b96-c8165c99c8e1'::uuid, 31.19031::double precision, 130.576263::double precision, '鹿児島県指宿市山川大山602-8'),
    ('9e45e16d-a256-3fba-a787-09edf265c419'::uuid, 41.790636::double precision, 140.751944::double precision, '北海道函館市本町23-5 第7LC館1F'),
    ('355febf3-86c8-20fc-4844-16e581d6fcc4'::uuid, 31.159101::double precision, 130.588373::double precision, '鹿児島県指宿市山川岡児ケ水1581-34'),
    ('86716218-1066-3d17-03eb-bc3d8e406c31'::uuid, 41.772713::double precision, 140.72557::double precision, '北海道函館市若松町9-15 どんぶり横丁市場内'),
    ('aaabe7b2-eb23-9f47-9e90-c2a430e6674c'::uuid, 31.590524::double precision, 130.562298::double precision, '鹿児島県鹿児島市住吉町10-1'),
    ('6934f1f7-cb0a-ec95-c15f-dc1904f57217'::uuid, 41.772649::double precision, 140.725796::double precision, '北海道函館市若松町9-15 どんぶり横丁市場内'),
    ('deb8541b-9dae-6047-3b1a-7b34dc800d44'::uuid, 31.803928::double precision, 130.711795::double precision, '鹿児島県霧島市溝辺町麓1377-1'),
    ('ed05be51-6efc-1092-8848-64a5e2909bc9'::uuid, 41.76596::double precision, 140.710809::double precision, '北海道函館市元町33-14 旧イギリス領事館内'),
    ('803aeb8d-7f82-d686-e102-06af8f7a1d55'::uuid, 31.229815::double precision, 130.651953::double precision, '鹿児島県指宿市湯の浜5-25-18'),
    ('77ad97aa-6d58-3ce1-8b07-55d06579c5bc'::uuid, 31.591492::double precision, 130.593414::double precision, '鹿児島県鹿児島市桜島横山町1722-3'),
    ('6cafdad2-bbdd-d404-0dda-6d93ee0f2670'::uuid, 31.617415::double precision, 130.577197::double precision, '鹿児島県鹿児島市吉野町9700-1'),
    ('701ee750-dd61-e063-d8c7-4c19bdd7979c'::uuid, 31.618164::double precision, 130.578879::double precision, '鹿児島県鹿児島市吉野町9700-1 仙巌園内'),
    ('a036db89-cf73-e3e8-e1c4-de2a26ad3c7f'::uuid, 31.596289::double precision, 130.564472::double precision, '鹿児島県鹿児島市本港新町3-1 かごしま水族館内'),
    ('3ca934a7-fe28-c9bd-ed69-9bbb96e615e3'::uuid, 41.766723::double precision, 140.716587::double precision, '北海道函館市末広町13-9 金森洋物館'),
    ('51903a11-5490-3693-156b-90afd370152b'::uuid, 31.594749::double precision, 130.547266::double precision, '鹿児島県鹿児島市新照院町41-1'),
    ('de2e9dad-892e-d87a-666c-4c81adddd431'::uuid, 31.581625::double precision, 130.545664::double precision, '鹿児島県鹿児島市上之園町19-30'),
    ('c75485a8-0427-ae61-3919-539669095e88'::uuid, 31.555089::double precision, 130.678888::double precision, '鹿児島県鹿児島市有村町952'),
    ('e5651e6b-7dd6-3882-e7b4-be4cb6ffadc1'::uuid, 31.238181::double precision, 130.642726::double precision, '鹿児島県指宿市湊1-2-11'),
    ('a8cca09f-7a16-c06a-9f35-09c2281cd5f7'::uuid, 41.772731::double precision, 140.725577::double precision, '北海道函館市若松町9-15 どんぶり横丁市場内'),
    ('8444dbd2-3337-a580-a7b7-9bb4735adce4'::uuid, 31.577806::double precision, 130.602741::double precision, '鹿児島県鹿児島市桜島赤水町3629-3'),
    ('71fdfdf6-d770-93c3-7533-9b9bd1119494'::uuid, 31.618301::double precision, 130.579001::double precision, '鹿児島県鹿児島市吉野町9700-1 仙巌園内'),
    ('a2cad0ce-97e0-f9a4-6db7-50e6790fd228'::uuid, 31.591481::double precision, 130.629991::double precision, '鹿児島県鹿児島市桜島小池町1025'),
    ('7428cd3c-3178-dc87-be63-7ca37c9db450'::uuid, 31.527364::double precision, 130.536718::double precision, '鹿児島県鹿児島市東開町7'),
    ('cfec908c-d794-f288-4f13-ae5fe56bc4a7'::uuid, 41.772831::double precision, 140.725418::double precision, '北海道函館市若松町9-15 どんぶり横丁市場内'),
    ('23a6b660-7a03-d6c1-a66b-fce044b9bccb'::uuid, 31.6177::double precision, 130.577816::double precision, '鹿児島県鹿児島市吉野町9700-1 仙巌園内'),
    ('17237ad0-a60d-11d1-452d-3373f7b9f8ac'::uuid, 41.772719::double precision, 140.725352::double precision, '北海道函館市若松町9-15 どんぶり横丁市場内'),
    ('9ee7c58c-f03b-3192-13a7-bda1f3df84f1'::uuid, 31.58169::double precision, 130.54504::double precision, '鹿児島県鹿児島市中央町16-9 中原ビル1F'),
    ('a2a5a5ef-eb8b-fa7f-c3f0-d6321693b4f0'::uuid, 31.169957::double precision, 130.584915::double precision, '鹿児島県指宿市山川岡児ケ水1611'),
    ('a4dc8ba3-157f-8f35-2782-dd0dc83de47b'::uuid, 41.766493::double precision, 140.716378::double precision, '北海道函館市末広町14-12'),
    ('b64c31af-fc50-d2d9-10eb-f1b2c9922937'::uuid, 41.79467::double precision, 140.75402::double precision, '北海道函館市五稜郭町43-9'),
    ('aa09d164-f1b3-7ffe-5c57-87e2cfe459a1'::uuid, 41.766638::double precision, 140.718826::double precision, '北海道函館市豊川町11-17'),
    ('7e0dfd19-deff-b407-5c52-a8d0a1f7ae0d'::uuid, 41.765442::double precision, 140.709479::double precision, '北海道函館市元町12'),
    ('439b2faf-4cd5-6df7-ae7a-24128db7abd3'::uuid, 41.797002::double precision, 140.756841::double precision, '北海道函館市五稜郭町44-3'),
    ('01671166-4dd3-aad2-3f7f-734bcd504848'::uuid, 41.77259::double precision, 140.725759::double precision, '北海道函館市若松町9-15 どんぶり横丁市場内'),
    ('05ee193e-8db4-219f-079e-76351fff2f51'::uuid, 41.766523::double precision, 140.716429::double precision, '北海道函館市末広町14-12 函館ヒストリープラザ内'),
    ('4120f360-d5d1-6163-e057-4ec583f2e2e7'::uuid, 41.762791::double precision, 140.7122::double precision, '北海道函館市元町3-13'),
    ('b4e7e73f-e8a5-6d8a-05c4-da397868be83'::uuid, 41.760902::double precision, 140.714267::double precision, '北海道函館市元町19-7'),
    ('db6eca90-d7cf-18de-4471-f88c037f86f9'::uuid, 41.76595::double precision, 140.710658::double precision, '北海道函館市元町33-14'),
    ('19bbd98c-fb3f-c1ad-3b11-a231336be5f2'::uuid, 41.774009::double precision, 140.789501::double precision, '北海道函館市湯川町3-1-15')
), drafts as (
    update public.catalog_place_drafts p set address = v.address
    from verified v where p.id = v.id and p.lat = v.lat and p.lng = v.lng and btrim(p.address) = ''
    returning p.id
)
update public.catalog_places p set address = v.address
from verified v where p.id = v.id and p.lat = v.lat and p.lng = v.lng and btrim(p.address) = '';
alter table public.catalog_place_drafts enable trigger catalog_keep_merged_source;
commit;
