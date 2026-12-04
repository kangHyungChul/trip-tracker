import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('./memberAuth', () => ({ getMemberClient: async () => ({ rpc }) }));
const { deleteCatalogPlace } = await import('./catalogAdmin');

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
