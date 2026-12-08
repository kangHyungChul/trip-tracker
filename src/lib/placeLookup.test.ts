import { afterEach, describe, expect, it, vi } from 'vitest';
import { addressAtPosition, resolveLocation, resolveLocationWithFallback } from './placeLookup';

it('좌표로 주소를 조회할 때 행정구역보다 건물 주소를 사용한다', async () => {
    const point = { lat: 31.596, lng: 130.565 };
    const geocode = vi.fn().mockResolvedValue({ results: [
        { types: ['locality'], formatted_address: '가고시마시' },
        { types: ['premise'], formatted_address: '3-1 Honkōshinmachi' },
    ] });
    vi.stubGlobal('google', { maps: { importLibrary: async () => ({ Geocoder: class { geocode = geocode; } }) } });
    try {
        await expect(addressAtPosition(point)).resolves.toBe('3-1 Honkōshinmachi');
        expect(geocode).toHaveBeenCalledWith({ location: point });
    } finally {
        vi.unstubAllGlobals();
    }
});

describe('한글 우선 장소 검색', () => {
    const place = { displayName: '하코다테 공항', location: { lat: () => 41.77, lng: () => 140.82 } };
    function mockSearch() {
        const search = vi.fn();
        vi.stubGlobal('google', { maps: { importLibrary: async () => ({ Place: { searchByText: search } }) } });
        return search;
    }
    afterEach(() => vi.unstubAllGlobals());

    it('한글 결과가 있으면 현지어를 조회하지 않는다', async () => {
        const search = mockSearch().mockResolvedValue({ places: [place] });
        await expect(resolveLocationWithFallback('하코다테 공항', '函館空港')).resolves.toMatchObject({ lat: 41.77 });
        expect(search).toHaveBeenCalledTimes(1);
        expect(search).toHaveBeenCalledWith(expect.objectContaining({ textQuery: '하코다테 공항' }));
    });

    it('한글 결과가 없을 때만 현지어로 이어서 검색한다', async () => {
        const search = mockSearch().mockResolvedValueOnce({ places: [] }).mockResolvedValueOnce({ places: [place] });
        await expect(resolveLocationWithFallback('하코다테 공항', '函館空港')).resolves.toMatchObject({ lat: 41.77 });
        expect(search.mock.calls.map(([request]) => request.textQuery)).toEqual(['하코다테 공항', '函館空港']);
    });
});

describe('좌표가 든 구글지도 URL의 주소', () => {
    const url = 'https://www.google.com/maps/place/Kagoshima+Aquarium/@31.5966,130.5651,17z';
    function mockSearch(lat: number, lng: number) {
        const search = vi.fn().mockResolvedValue({ places: [{
            displayName: '가고시마 수족관', formattedAddress: '3-1 Honkoshinmachi', location: { lat: () => lat, lng: () => lng },
        }] });
        vi.stubGlobal('google', { maps: { importLibrary: async () => ({ Place: { searchByText: search } }) } });
        return search;
    }
    afterEach(() => vi.unstubAllGlobals());

    it('주소가 필요할 때만 장소 이름으로 검색하고, 좌표는 URL 값을 그대로 쓴다', async () => {
        const search = mockSearch(31.5967, 130.5652);
        await expect(resolveLocation(url)).resolves.toMatchObject({ lat: 31.5966, address: '' });
        expect(search).not.toHaveBeenCalled();
        await expect(resolveLocation(url, null, { withAddress: true }))
            .resolves.toMatchObject({ lat: 31.5966, lng: 130.5651, address: '3-1 Honkoshinmachi' });
    });

    it('검색 결과가 URL 위치와 멀면 주소를 쓰지 않는다', async () => {
        mockSearch(31.7, 130.7);
        await expect(resolveLocation(url, null, { withAddress: true })).resolves.toMatchObject({ address: '' });
    });
});
