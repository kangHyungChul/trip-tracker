import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveLocationWithFallback } from './placeLookup';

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
