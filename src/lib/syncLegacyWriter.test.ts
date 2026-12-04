import { afterEach, expect, it, vi } from 'vitest';
import { syncKey, tripKey } from './storage';
import { createTrip } from './trip';
import { toTripPayload } from './tripPayload';

const account = 'member-for-test';
vi.mock('./memberAuth', async importOriginal => ({
    ...await importOriginal<typeof import('./memberAuth')>(),
    getMemberClient: async () => ({ auth: { getSession: async () => ({ data: { session: { user: { id: account }, access_token: 'member-token' } } }) } }),
}));

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.resetModules();
});

it('공유 저장소의 구버전 변경을 새 RPC로 올리지 않고 충돌로 남긴다', async () => {
    const url = 'https://trip-test.supabase.co';
    vi.stubEnv('VITE_SUPABASE_URL', url);
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-key');
    const trip = createTrip('구버전 변경');
    const legacy = JSON.stringify(toTripPayload(trip));
    const cache = new Map([
        [tripKey(trip.id), legacy],
        [syncKey(trip.id), JSON.stringify({ url, revision: 4, dirty: true })],
    ]);
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => cache.get(key) ?? null,
        setItem: (key: string, value: string) => cache.set(key, value),
        removeItem: (key: string) => cache.delete(key),
    });
    const request = vi.fn(async (_input: string) => {
        const response = { status: 200, body: { id: trip.id, owner_id: account, payload: { ...toTripPayload(trip), futureField: 'keep' }, revision: 4, deleted_at: null } };
        return new Response(JSON.stringify(response.body), { status: response.status, headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', request);

    const storage = await import('./storage');
    vi.spyOn(storage, 'tripMemberId').mockReturnValue(account);
    const { syncOne, pendingConflicts } = await import('./sync');
    await syncOne(trip.id);
    await vi.waitFor(() => expect(pendingConflicts()).toContain(trip.id));

    expect(request.mock.calls.map(([input]) => new URL(input).pathname)).toEqual(['/rest/v1/trips']);
    expect(cache.get(tripKey(trip.id))).toBe(legacy);
    expect(JSON.parse(cache.get(syncKey(trip.id))!)).toMatchObject({ revision: 4, dirty: true });
});

it('충돌 내용을 검토해 직접 승인한 뒤 회원 API로 보낸다', async () => {
    const url = 'https://trip-test.supabase.co';
    vi.stubEnv('VITE_SUPABASE_URL', url);
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'test-key');
    const trip = createTrip('기존 여행');
    const cache = new Map([
        [tripKey(trip.id), JSON.stringify(toTripPayload(trip))],
        [syncKey(trip.id), JSON.stringify({ url, revision: 4, dirty: true })],
    ]);
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => cache.get(key) ?? null,
        setItem: (key: string, value: string) => cache.set(key, value),
        removeItem: (key: string) => cache.delete(key),
    });
    let revision = 4;
    const request = vi.fn(async (input: string) => {
        const path = new URL(input).pathname;
        const body = path.includes('/rpc/') ? ++revision : { id: trip.id, owner_id: account, payload: toTripPayload(trip), revision, deleted_at: null };
        return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', request);

    const storage = await import('./storage');
    vi.spyOn(storage, 'tripMemberId').mockReturnValue(account);
    const { syncOne, resolveConflict, pendingConflicts } = await import('./sync');
    const { readTrip, writeTrip } = await import('./tripStore');
    await syncOne(trip.id);
    await vi.waitFor(() => expect(pendingConflicts()).toContain(trip.id));
    await resolveConflict(trip.id, 'mine');
    expect(readTrip(trip.id)).toMatchObject({ currentWriter: true });

    writeTrip({ ...trip, title: '같은 기기의 다음 변경' });
    cache.set(syncKey(trip.id), JSON.stringify({ url, revision: 5, dirty: true }));
    await syncOne(trip.id);
    await vi.waitFor(() => expect(JSON.parse(cache.get(syncKey(trip.id))!)).toMatchObject({ revision: 6, dirty: false }));
    expect(request.mock.calls.map(([input]) => new URL(input).pathname).filter(path => path.includes('/rpc/')))
        .toEqual(['/rest/v1/rpc/save_member_trip', '/rest/v1/rpc/save_member_trip']);
});

it('현재 앱이 로컬에 쓴 표식만 읽고 백업 형식에는 넣지 않는다', async () => {
    const cache = new Map<string, string>();
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => cache.get(key) ?? null,
        setItem: (key: string, value: string) => cache.set(key, value),
    });
    const trip = createTrip('작성 버전');
    const { readTrip, writeTrip } = await import('./tripStore');
    expect(toTripPayload(trip)).not.toHaveProperty('writerVersion');
    writeTrip(trip, false);
    expect(readTrip(trip.id)).toMatchObject({ currentWriter: false });
    writeTrip(trip);
    expect(readTrip(trip.id)).toMatchObject({ currentWriter: true });
});
