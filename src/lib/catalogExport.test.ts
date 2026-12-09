import { expect, it } from 'vitest';
import { catalogExcelBlob, catalogExportTrip } from './catalogExport';
import { catalogDraftsFromTrip, catalogPlaceMarker, type PlaceDraft } from './placeCatalog';
import { parseTrip } from './trip';
import { planCatalogImport } from './catalogDataImport';
import { getCatalogCategories, publishCatalogCategories, categoryMatches, catalogCategoryFilter } from './placeCategories';
import type { CandidateCategory } from '../types';

it('내보낸 장소 목록을 기존 여행 JSON 검증기와 관리자 가져오기가 읽는다', () => {
    const place: PlaceDraft = {
        id: 'place-1', name: '검증 카페', local_name: '喫茶店', category: 'cafe', aliases: '',
        address: '函館市', lat: 41.77, lng: 140.73, description: '설명', hours: '09:00–18:00',
        website: 'https://example.com/', google_maps_url: 'https://www.google.com/maps?cid=123', review_note: '내부 메모',
        region_id: 'hakodate', area_id: 'hakodate:bay',
        short_description: '항구가 내려다보이는 카페',
    };
    const json = catalogExportTrip([place]);
    const decoded = JSON.parse(JSON.stringify(json));
    expect(parseTrip(decoded).candidates).toMatchObject([{
        name: place.name, localQuery: place.local_name, query: '검증 카페 函館市',
        catalogPlaceId: place.id, lat: place.lat, lng: place.lng,
        googleMapsUrl: place.google_maps_url,
        region_id: 'hakodate', area_id: 'hakodate:bay',
        short_description: place.short_description,
    }]);
    expect(catalogDraftsFromTrip(decoded, [])).toMatchObject([{
        name: place.name, local_name: place.local_name, category: place.category, lat: place.lat, lng: place.lng,
        google_maps_url: place.google_maps_url,
    }]);
    expect(planCatalogImport(decoded, [])[0].place).toMatchObject({ region_id: 'hakodate', area_id: 'hakodate:bay' });
    expect(planCatalogImport(decoded, [])[0].place.short_description).toBe(place.short_description);
});

it('Excel 통합 문서를 생성한다', async () => {
    const blob = await catalogExcelBlob([{ label: '하코다테', places: [] }], new Map());
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    expect(new TextDecoder().decode(bytes)).toContain('xl/worksheets/sheet1.xml');
});

it('사용자 정의 카테고리는 검색과 여행용 JSON에서 ID를 유지하고 기본 아이콘만 따로 적용한다', () => {
    const id: CandidateCategory = 'category-00000000-0000-4000-8000-000000000001';
    const initial = getCatalogCategories();
    publishCatalogCategories([...initial, { key: id, label: '야경 명소', defaultIcon: 'mountain', categories: [id] }]);
    try {
        const place: PlaceDraft = {
            id: 'custom-place', name: '검증 전망대', local_name: '', aliases: '', address: '', description: '',
            category: id, lat: 41.77, lng: 140.73, hours: '', website: '', review_note: '',
        };
        expect(catalogCategoryFilter([id])).toBe(id);
        expect(categoryMatches(id, [id])).toBe(true);
        expect(catalogPlaceMarker(place).category).toBe('mountain');
        expect(catalogPlaceMarker({ ...place, icon: 'cafe' }).category).toBe('cafe');
        expect(planCatalogImport(catalogExportTrip([place]), [])[0].place.category).toBe(id);
    } finally {
        publishCatalogCategories(initial);
    }
});
