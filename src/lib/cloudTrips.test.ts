import { afterEach, expect, it, vi } from 'vitest';
import { createTrip } from './trip';
import { toTripPayload } from './tripPayload';

const account = 'member-for-test';
vi.mock('./memberAuth', async importOriginal => ({
    ...await importOriginal<typeof import('./memberAuth')>(),
    getMemberClient: async () => ({ auth: { getSession: async () => ({ data: { session: { user: { id: account }, access_token: 'member-token' } } }) } }),
}));

async function useTestAccount() {
    const { setTripMemberId } = await import('./storage');
    setTripMemberId(account);
}

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
});

it('클라우드 첫 조회에서 클라이언트를 불러와 응답을 현재 여행 형식으로 읽는다', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://trip-test.supabase.co');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-publishable-key');
    const trip = createTrip('테스트 여행');
    const request = vi.fn(async () => new Response(JSON.stringify([
        { id: trip.id, owner_id: account, payload: toTripPayload(trip), revision: 4, updated_at: '2026-12-01T00:00:00Z', deleted_at: null },
    ]), { headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', request);

    await useTestAccount();
    const { listCloudTrips, isCloudEnabled } = await import('./cloudTrips');
    expect(isCloudEnabled()).toBe(true);
    expect(request).not.toHaveBeenCalled();

    const rows = await listCloudTrips([trip.id]);
    expect(rows).toMatchObject([{ id: trip.id, permission: 'owner', revision: 4, trip: { title: trip.title } }]);
    expect(request).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining('https://trip-test.supabase.co/rest/v1/trips?'), expect.anything(),
    );
});

it('회원 저장 RPC가 없는 경우 공개 RPC로 재시도하지 않는다', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://trip-test.supabase.co');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-publishable-key');
    const request = vi.fn()
        .mockImplementationOnce(async () => new Response(JSON.stringify({
            code: 'PGRST202', message: 'Could not find the function public.save_member_trip in the schema cache',
        }), { status: 404, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', request);
    await useTestAccount();
    const { saveCloudTrip } = await import('./cloudTrips');
    await expect(saveCloudTrip(createTrip('테스트 여행'), 2)).rejects.toThrow('마이그레이션');
    expect(request.mock.calls.map(([url]) => new URL(url).pathname)).toEqual(['/rest/v1/rpc/save_member_trip']);
});

it('새 저장 RPC의 충돌은 이전 RPC로 재시도하지 않는다', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://trip-test.supabase.co');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-publishable-key');
    const request = vi.fn(async () => new Response(JSON.stringify({
        code: 'P0001', message: 'revision_conflict',
    }), { status: 400, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', request);
    await useTestAccount();
    const { saveCloudTrip, ConflictError } = await import('./cloudTrips');
    await expect(saveCloudTrip(createTrip('테스트 여행'), 2)).rejects.toBeInstanceOf(ConflictError);
    expect(request).toHaveBeenCalledTimes(1);
});

it('잘못된 URL에서는 클라우드 조회를 시작하지 않는다', async () => {
    vi.doUnmock('./memberAuth');
    vi.resetModules();
    vi.stubEnv('VITE_SUPABASE_URL', 'not-a-url');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-publishable-key');
    const { isCloudEnabled, cloudConnectError, listCloudTrips } = await import('./cloudTrips');
    expect(isCloudEnabled()).toBe(false);
    expect(cloudConnectError()).toBe('');
    await expect(listCloudTrips(['some-trip'])).rejects.toThrow('연결 설정');
});
