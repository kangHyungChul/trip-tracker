import { afterEach, expect, it, vi } from 'vitest';
import { createTrip } from './trip';
import { toTripPayload } from './tripPayload';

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
        { id: trip.id, payload: toTripPayload(trip), revision: 4, updated_at: '2026-12-01T00:00:00Z', deleted_at: null },
    ]), { headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', request);

    const { listCloudTrips, isCloudEnabled } = await import('./cloudTrips');
    expect(isCloudEnabled()).toBe(true);
    expect(request).not.toHaveBeenCalled();

    const rows = await listCloudTrips();
    expect(rows).toMatchObject([{ id: trip.id, revision: 4, trip: { title: trip.title } }]);
    expect(request).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining('https://trip-test.supabase.co/rest/v1/trips?'), expect.anything(),
    );
});

it('새 RPC가 없는 서버에서만 이전 저장 RPC를 사용한다', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://trip-test.supabase.co');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-publishable-key');
    const request = vi.fn()
        .mockImplementationOnce(async () => new Response(JSON.stringify({
            code: 'PGRST202', message: 'Could not find the function public.save_trip_v2 in the schema cache',
        }), { status: 404, headers: { 'Content-Type': 'application/json' } }))
        .mockImplementationOnce(async () => new Response('3', { headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', request);
    const { saveCloudTrip } = await import('./cloudTrips');
    expect(await saveCloudTrip(createTrip('테스트 여행'), 2)).toBe(3);
    expect(request.mock.calls.map(([url]) => new URL(url).pathname)).toEqual(['/rest/v1/rpc/save_trip_v2', '/rest/v1/rpc/save_trip']);
});

it('새 저장 RPC의 충돌은 이전 RPC로 재시도하지 않는다', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://trip-test.supabase.co');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-publishable-key');
    const request = vi.fn(async () => new Response(JSON.stringify({
        code: 'P0001', message: 'revision_conflict',
    }), { status: 400, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', request);
    const { saveCloudTrip, ConflictError } = await import('./cloudTrips');
    await expect(saveCloudTrip(createTrip('테스트 여행'), 2)).rejects.toBeInstanceOf(ConflictError);
    expect(request).toHaveBeenCalledTimes(1);
});

it('잘못된 URL에서는 클라우드 조회를 시작하지 않는다', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'not-a-url');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-publishable-key');
    const { isCloudEnabled, cloudConnectError, listCloudTrips } = await import('./cloudTrips');
    expect(isCloudEnabled()).toBe(false);
    expect(cloudConnectError()).toContain('URL');
    await expect(listCloudTrips()).rejects.toThrow('URL');
});
