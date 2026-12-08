import { expect, it } from 'vitest';
import { blankStop, createTrip, parseTrip } from './trip';
import { createCatalogCandidate, scheduleCatalogPlace } from './placeCatalog';
import type { CatalogPlace } from './placeCatalog';
import { catalogCandidateView, catalogStopView, hasCatalogLink, matchTripCatalogPlaces, tripCatalogLookup, tripCatalogReferences, type TripCatalogReference } from './tripCatalog';
import { stopDestination } from './itinerary';

const cafe: CatalogPlace = {
    id: '00000000-0000-0000-0000-000000000011', name: '하코다테 카페', local_name: '函館カフェ',
    category: 'cafe', icon: 'cafe', icon_color: '#113355', aliases: '',
    lat: 41.77, lng: 140.73, address: '하코다테', description: '운영 장소 안내', hours: '09:00–17:00', website: '',
};
const other = { ...cafe, id: '00000000-0000-0000-0000-000000000012' };
const legacy: TripCatalogReference = { key: 'legacy', name: cafe.name, lat: 41.7701, lng: 140.73 };

it('장소를 선택한 일정 뒤에 삽입하고 이미 방문 예정인 장소도 다시 추가할 수 있다', () => {
    const trip = createTrip('여행', undefined, '2026-12-08', '2026-12-08');
    const day = trip.days[0];
    day.stops = [
        { ...blankStop(), id: 'first', title: '공회당', lat: 41.7, lng: 140.7 },
        { ...blankStop(), id: 'last', title: '호텔', lat: 41.8, lng: 140.8, mode: 'transit' },
    ];
    const inserted = scheduleCatalogPlace(trip, cafe, day.id, 'first');
    expect(inserted.trip.days[0].stops.map(stop => stop.title)).toEqual(['공회당', cafe.name, '호텔']);
    expect(inserted.trip.days[0].stops.map(stop => stop.mode).slice(1)).toEqual(['walking', 'transit']);
    const appended = scheduleCatalogPlace(inserted.trip, cafe, day.id);
    expect(appended.trip.days[0].stops.at(-1)?.catalogPlaceId).toBe(cafe.id);
    expect(appended.stop.id).not.toBe(inserted.stop.id);
    expect(() => scheduleCatalogPlace(trip, cafe, day.id, 'removed')).toThrow('삽입 기준 장소가 삭제되었습니다.');
});

it('requests the same public rows when local coordinates, order, or linked snapshot names change', () => {
    const linked = { ...legacy, key: 'linked', name: '기존 이름', id: cafe.id };
    expect(tripCatalogLookup([legacy, linked])).toEqual(tripCatalogLookup([
        { ...linked, name: '새 이름' }, { ...legacy, lat: null, lng: null },
    ]));
    expect(tripCatalogLookup([{ ...legacy, name: '다른 이름' }])).not.toEqual(tripCatalogLookup([legacy]));
});

it('uses the explicit published place and only links a legacy stop to a unique nearby name', () => {
    expect(matchTripCatalogPlaces([legacy], [cafe, { ...other, lat: 42 }]).get(legacy.key)).toEqual(cafe);
    expect(matchTripCatalogPlaces([legacy], [cafe, other]).has(legacy.key)).toBe(false);
    expect(matchTripCatalogPlaces([{ ...legacy, name: '다른 카페' }], [cafe]).has(legacy.key)).toBe(false);
    expect(matchTripCatalogPlaces([{ ...legacy, id: other.id }], [cafe]).has(legacy.key)).toBe(false);
    expect(matchTripCatalogPlaces([{ ...legacy, id: other.id }], [cafe, other]).get(legacy.key)).toEqual(other);
});

it('round-trips personal fields and refreshes public content without replacing overrides', () => {
    const trip = createTrip('카탈로그 여행');
    const candidate = { ...createCatalogCandidate(trip, cafe), note: '케이크 먹기', catalogIcon: 'restaurant' as const, catalogIconColor: '#224466' };
    const restored = parseTrip({ ...trip, candidates: [candidate] }).candidates![0];
    const updated = catalogCandidateView(restored, { ...cafe, hours: '10:00–18:00', name: '새 이름' });
    expect(updated).toMatchObject({ name: '새 이름', hours: '10:00–18:00', note: '케이크 먹기', catalogIcon: 'restaurant', iconColor: '#224466' });
    expect(createCatalogCandidate({ ...trip, candidates: [restored] }, cafe)).toMatchObject({ note: '케이크 먹기', catalogIconColor: '#224466' });
});

it('영구 삭제로 전환한 후보는 기존 ID를 보존하고 공개 장소에 다시 연결하지 않는다', () => {
    const trip = createTrip('카탈로그 여행');
    const candidate = { ...createCatalogCandidate(trip, cafe), catalogPlaceId: undefined,
        catalogDetached: true as const, note: '사용자 메모' };
    const restored = parseTrip({ ...trip, candidates: [candidate] });
    expect(restored.candidates?.[0]).toMatchObject({ id: candidate.id, catalogDetached: true, note: '사용자 메모' });
    expect(hasCatalogLink(restored.candidates![0])).toBe(false);
    expect(tripCatalogReferences(restored)).toEqual([]);
});

it('병합한 일정과 후보는 기준 장소 상세를 조회하면서 저장된 좌표와 길찾기 위치를 유지한다', () => {
    const oldPoint = { lat: 41.8, lng: 140.8 };
    const candidate = { ...createCatalogCandidate(createTrip('여행'), cafe), ...oldPoint, catalogKeepPosition: true as const };
    const stop = { ...blankStop(), id: 'stop', ...oldPoint, note: '내 메모', catalogKeepPosition: true as const };
    const displayed = catalogStopView(stop, other);
    expect(displayed).toMatchObject({ ...oldPoint, note: '내 메모' });
    expect(stopDestination(displayed)).toBe('41.8,140.8');
    expect(catalogCandidateView(candidate, other)).toMatchObject(oldPoint);
});
