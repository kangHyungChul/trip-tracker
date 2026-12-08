import { afterEach, expect, it, vi } from 'vitest';
import { findCatalogPlaces } from './placeCatalog';
import { findGoogleRegistrationPlaces, findRegistrationPlaces } from './registrationPlaceLookup';

vi.mock('./placeCatalog', () => ({ findCatalogPlaces: vi.fn() }));
const catalog = vi.mocked(findCatalogPlaces);
const place = { id: 'first', name: '같은 카페', local_name: 'カフェ', aliases: '', category: 'cafe' as const,
    lat: 41.8, lng: 140.7, address: '하코다테', description: '', hours: '', website: '' };
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

it('좌표가 들어 있는 링크는 검색 API를 호출하지 않는다', async () => {
    const url = 'https://maps.google.com/?q=41.8,140.7';
    await expect(findRegistrationPlaces(url, undefined)).resolves.toMatchObject({
        kind: 'match', fromLink: true, place: { lat: 41.8, lng: 140.7, address: '', googleMapsUrl: url },
    });
    expect(catalog).not.toHaveBeenCalled();
});

it('짧은 링크를 풀어 좌표를 읽어도 붙여넣은 공유 링크를 유지한다', async () => {
    const url = 'https://maps.app.goo.gl/Share';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: true, json: async () => ({ url: 'https://maps.google.com/?q=41.8,140.7' }),
    }));
    await expect(findRegistrationPlaces(url, undefined)).resolves.toMatchObject({
        kind: 'match', place: { lat: 41.8, lng: 140.7, googleMapsUrl: url },
    });
});

it('현지어 일치 한 곳은 등록 정보를 사용하고, 동명 장소는 주소가 있는 선택지로 반환한다', async () => {
    const first = { place, distance_m: null };
    catalog.mockResolvedValueOnce([first]).mockResolvedValueOnce([
        first, { place: { ...place, id: 'second', address: '삿포로', lat: 43 }, distance_m: null },
    ]);
    await expect(findRegistrationPlaces('カフェ', undefined)).resolves.toMatchObject({
        kind: 'match', place: { address: '하코다테' },
    });
    await expect(findRegistrationPlaces('같은 카페', undefined)).resolves.toMatchObject({
        kind: 'choices', places: [{ address: '하코다테' }, { address: '삿포로' }],
    });
});

it('미등록 장소의 Google 검색 결과도 여러 곳을 반환한다', async () => {
    catalog.mockResolvedValue([]);
    const searchByText = vi.fn().mockResolvedValue({ places: ['하코다테', '삿포로'].map((address, index) => ({
        displayName: '같은 카페', formattedAddress: address, location: { lat: () => 41 + index, lng: () => 140 },
    })) });
    vi.stubGlobal('google', { maps: { importLibrary: async () => ({ Place: { searchByText } }) } });
    const result = await findRegistrationPlaces('같은 카페', undefined);
    expect(result.kind).toBe('google');
    expect(searchByText).not.toHaveBeenCalled();
    await expect(findGoogleRegistrationPlaces('같은 카페')).resolves.toMatchObject([{ address: '하코다테' }, { address: '삿포로' }]);
    expect(searchByText).toHaveBeenCalledTimes(1);
});
