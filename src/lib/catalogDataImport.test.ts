import { expect, it } from 'vitest';
import { CATALOG_BACKUP_FORMAT, catalogImportChanges, catalogImportHasValue, catalogImportValues, planCatalogImport } from './catalogDataImport';
import type { PlaceDraft } from './placeCatalog';
import { catalogExportTrip } from './catalogExport';

const draft: PlaceDraft = {
    id: 'first', category: 'cafe', name: '같은 이름', local_name: 'カフェ', lat: 41, lng: 140,
    aliases: '', address: '기존 주소', description: '유지할 설명', hours: '닫음', website: '', review_note: '',
};
const backup = (place: object) => ({ format: CATALOG_BACKUP_FORMAT, version: 1, places: [{ draft: place }] });

it('백업의 지도 링크를 복원하고 누락과 명시적 삭제를 구분한다', () => {
    const link = 'https://www.google.com/maps?cid=123';
    expect(planCatalogImport(backup({ ...draft, google_maps_url: link }), [draft])[0].place.google_maps_url).toBe(link);
    expect(planCatalogImport(backup({ ...draft, google_maps_url: null }), [draft])[0].place.google_maps_url).toBeNull();
    expect(planCatalogImport(backup(draft), [draft])[0].place).not.toHaveProperty('google_maps_url');
    expect(() => planCatalogImport(backup({ ...draft, google_maps_url: 'https://example.com' }), [draft])).toThrow();
});

it('백업 ID가 있으면 이름이 달라도 기존 장소에 연결하고, 동명 장소는 모두 표시한다', () => {
    const existing = [draft, { ...draft, id: 'second', address: '다른 주소' }];
    expect(planCatalogImport(backup({ id: draft.id, name: '변경된 이름', category: 'cafe' }), existing)[0].matches).toEqual([draft]);
    expect(planCatalogImport(backup({ name: draft.name, category: 'cafe' }), existing)[0].matches).toEqual(existing);
});

it('누락된 필드는 유지하고 빈 문자열 삭제와 좌표 변경을 개별 선택할 수 있다', () => {
    const { place } = planCatalogImport(backup({ id: draft.id, name: draft.name, category: 'cafe', hours: '', lat: 42, lng: 140 }), [draft])[0];
    const fields = catalogImportChanges(place, draft);
    expect(fields.map(field => field.label)).toEqual(['좌표', '영업시간']);
    expect(catalogImportHasValue(place, fields[1])).toBe(false);
    expect(catalogImportValues(place, [fields[0]])).toEqual({ lat: 42, lng: 140 });
});

it('구형 여행 JSON은 신규 장소만 좌표로 분류하고 기존 장소의 지역은 보존한다', () => {
    const trip = catalogExportTrip([{ ...draft, lat: 41.77, lng: 140.73 }]);
    const [newPlace] = planCatalogImport(trip, []);
    expect(newPlace.place).toMatchObject({ region_id: 'hakodate', area_id: 'hakodate:station' });
    expect(newPlace.regionNote).toContain('좌표');
    const [matched] = planCatalogImport(trip, [{ ...draft, region_id: 'hakodate', area_id: 'hakodate:bay' }]);
    expect(catalogImportChanges(matched.place, matched.matches[0]).map(field => field.label)).not.toContain('지역');
});

it('좌표가 같아도 명시적인 미분류나 현재 카탈로그에 지정한 지역을 우선한다', () => {
    const regions = [{ key: 'custom', label: '신규 대지역', areas: [{ key: 'center', label: '중심가' }] }];
    const places = [
        { ...draft, lat: 41.77, lng: 140.73, region_id: null, area_id: null },
        { ...draft, id: 'second', name: '다른 장소', lat: 41.77, lng: 140.73, region_id: 'custom', area_id: 'custom:center' },
    ];
    const [unassigned, custom] = planCatalogImport(catalogExportTrip(places), [], regions);
    expect(unassigned.place).toMatchObject({ region_id: null, area_id: null });
    expect(custom.place).toMatchObject({ region_id: 'custom', area_id: 'custom:center' });
    const missing = planCatalogImport(catalogExportTrip([places[1]]), [], [])[0];
    expect(missing.place).toMatchObject({ region_id: null, area_id: null });
    expect(missing.regionNote).toContain('현재 지역 목록에 없습니다');
});

it('여행용 JSON에서 한 줄 설명 누락과 명시적 지우기를 구분한다', () => {
    const existing = { ...draft, short_description: '기존 한 줄 설명' };
    const withoutSummary = planCatalogImport(catalogExportTrip([draft]), [existing])[0].place;
    expect(catalogImportChanges(withoutSummary, existing).map(field => field.label)).not.toContain('한 줄 설명');
    const emptySummary = planCatalogImport(catalogExportTrip([{ ...draft, short_description: '' }]), [existing])[0].place;
    const fields = catalogImportChanges(emptySummary, existing).filter(field => field.label === '한 줄 설명');
    expect(catalogImportValues(emptySummary, fields)).toEqual({ short_description: '' });
    expect(() => planCatalogImport(catalogExportTrip([{ ...draft, short_description: '첫째 줄\n둘째 줄' }]), [])).toThrow(/한 줄 설명/);
});
