import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
const from = vi.fn();
vi.mock('./memberAuth', () => ({ getMemberClient: async () => ({ rpc, from }) }));
const { deleteCatalogPlace, updateCatalogDraftCoordinates } = await import('./catalogAdmin');
import type { PlaceDraft } from './placeCatalog';

describe('등록 장소 삭제', () => {
    beforeEach(() => rpc.mockReset());

    it('DB 함수로 초안과 공개본을 함께 지운다', async () => {
        rpc.mockResolvedValue({ error: null });
        await deleteCatalogPlace('place-1');
        expect(rpc).toHaveBeenCalledWith('delete_catalog_place', { place_id: 'place-1' });
    });

    it('마이그레이션 전이면 적용 안내를 보여준다', async () => {
        rpc.mockResolvedValue({ error: { code: 'PGRST202', message: 'Could not find the function' } });
        await expect(deleteCatalogPlace('place-1')).rejects.toThrow('마이그레이션');
    });

    it('DB 오류 코드를 읽을 수 있는 문장으로 바꾼다', async () => {
        rpc.mockResolvedValue({ error: { code: 'P0001', message: 'catalog_admin_required' } });
        await expect(deleteCatalogPlace('place-1')).rejects.toThrow('관리자만');
        rpc.mockResolvedValue({ error: { code: 'P0001', message: 'catalog_place_missing' } });
        await expect(deleteCatalogPlace('place-1')).rejects.toThrow('이미 삭제된');
    });
});

it('좌표만 수정하고 조회 이후 장소가 바뀐 경우 저장을 거부한다', async () => {
    const draft = { id: 'place-1', name: '카페', local_name: '喫茶店', address: '', lat: null, lng: 140.7 } as PlaceDraft;
    const point = { lat: 41.8, lng: 140.8 };
    const updated = { ...draft, ...point };
    const query = {
        update: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValueOnce({ data: updated, error: null })
            .mockResolvedValueOnce({ data: null, error: null }),
    };
    from.mockReturnValue(query);
    await expect(updateCatalogDraftCoordinates(draft, point)).resolves.toEqual(updated);
    expect(from).toHaveBeenCalledWith('catalog_place_drafts');
    expect(query.update).toHaveBeenCalledWith(point);
    expect(query.eq.mock.calls).toEqual([['id', draft.id], ['name', draft.name], ['local_name', draft.local_name], ['address', draft.address], ['lng', draft.lng]]);
    expect(query.is).toHaveBeenCalledWith('lat', null);
    await expect(updateCatalogDraftCoordinates(draft, point)).rejects.toThrow('장소가 변경');
});
