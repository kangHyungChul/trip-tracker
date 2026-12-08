import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('./memberAuth', () => ({ getMemberClient: async () => ({ rpc }) }));
const { purgeCatalogPlace, trashCatalogPlace, updateCatalogDraftCoordinates } = await import('./catalogAdmin');
import type { PlaceDraft } from './placeCatalog';

describe('등록 장소 삭제', () => {
    beforeEach(() => rpc.mockReset());

    it('기본 삭제는 휴지통으로 보내고 영구 삭제에는 조회한 영향 건수를 전달한다', async () => {
        rpc.mockResolvedValue({ error: null });
        const usage = { trips: 1, stops: 2, candidates: 1, bookmarks: 3 };
        await trashCatalogPlace('place-1');
        await purgeCatalogPlace('place-1', usage);
        expect(rpc).toHaveBeenNthCalledWith(1, 'manage_catalog_place_trash', { p_id: 'place-1', p_action: 'trash', p_expected: null });
        expect(rpc).toHaveBeenNthCalledWith(2, 'manage_catalog_place_trash', { p_id: 'place-1', p_action: 'purge', p_expected: usage });
    });

    it('마이그레이션 전이면 적용 안내를 보여준다', async () => {
        rpc.mockResolvedValue({ error: { code: 'PGRST202', message: 'Could not find the function' } });
        await expect(trashCatalogPlace('place-1')).rejects.toThrow('마이그레이션');
    });

    it('DB 오류 코드를 읽을 수 있는 문장으로 바꾼다', async () => {
        rpc.mockResolvedValue({ error: { code: 'P0001', message: 'catalog_admin_required' } });
        await expect(trashCatalogPlace('place-1')).rejects.toThrow('관리자만');
        rpc.mockResolvedValue({ error: { code: 'P0001', message: 'catalog_place_missing' } });
        await expect(trashCatalogPlace('place-1')).rejects.toThrow('이미 삭제된');
    });
});

it('좌표만 수정하고 조회 이후 장소가 바뀐 경우 저장을 거부한다', async () => {
    const draft = { id: 'place-1', name: '카페', local_name: '喫茶店', address: '', lat: null, lng: 140.7 } as PlaceDraft;
    const point = { lat: 41.8, lng: 140.8 };
    const updated = { ...draft, ...point };
    const data = { draft: updated, published: { ...updated, name: '공개 이름' } };
    rpc.mockReset().mockResolvedValueOnce({ data, error: null }).mockResolvedValueOnce({ data: null, error: null });
    await expect(updateCatalogDraftCoordinates(draft, point)).resolves.toEqual(data);
    expect(rpc).toHaveBeenCalledWith('correct_catalog_place_coordinates', {
        place_id: draft.id, original_name: draft.name, original_local_name: draft.local_name,
        original_address: draft.address, original_lat: draft.lat, original_lng: draft.lng,
        corrected_lat: point.lat, corrected_lng: point.lng,
    });
    await expect(updateCatalogDraftCoordinates(draft, point)).rejects.toThrow('장소가 변경');
});
