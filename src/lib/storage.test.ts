import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => vi.resetModules());

describe('storage keys', () => {
    it('회원이 없고 회원 저장소가 필요 없으면 공용 키를 씁니다', async () => {
        const { tripKey, tripIndexKey } = await import('./storage');
        expect(tripKey('a')).toBe('trip-tracker:trip:a');
        expect(tripIndexKey()).toBe('trip-tracker:trips');
    });

    it('앱 실행 중에는 로그인 전 guest, 로그인 후 회원 ID 아래에 나눠 저장합니다', async () => {
        const storage = await import('./storage');
        storage.requireMemberTripStorage();
        expect(storage.lastDayKey('a')).toBe('trip-tracker:member:guest:last-day:a');
        storage.setTripMemberId('user-1');
        expect(storage.tripRoleKey('a')).toBe('trip-tracker:member:user-1:trip-role:a');
        expect(storage.pendingDeletesKey()).toBe('trip-tracker:member:user-1:pending-deletes');
    });
});
