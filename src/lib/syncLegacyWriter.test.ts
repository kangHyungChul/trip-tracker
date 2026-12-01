import { afterEach, expect, it, vi } from 'vitest';
import { syncKey, tripKey } from './storage';
import { createTrip } from './trip';
import { toTripPayload } from './tripPayload';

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
    const request = vi.fn(async (input: string) => {
        const path = new URL(input).pathname;
        const response = path.endsWith('/rpc/save_trip')
            ? { status: 400, body: { code: 'P0001', message: 'client_upgrade_required' } }
            : { status: 200, body: { id: trip.id, payload: { ...toTripPayload(trip), futureField: 'keep' }, revision: 4, deleted_at: null } };
        return new Response(JSON.stringify(response.body), { status: response.status, headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', request);

    const { syncOne, pendingConflicts } = await import('./sync');
    await syncOne(trip.id);
    await vi.waitFor(() => expect(pendingConflicts()).toContain(trip.id));

    expect(request.mock.calls.map(([input]) => new URL(input).pathname)).toEqual(['/rest/v1/trips', '/rest/v1/rpc/save_trip']);
    expect(cache.get(tripKey(trip.id))).toBe(legacy);
    expect(JSON.parse(cache.get(syncKey(trip.id))!)).toMatchObject({ revision: 4, dirty: true });
});

it('이전 저장이 성공한 뒤 같은 기기에서 다음 변경을 새 API로 보낸다', async () => {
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
        const body = path.includes('/rpc/') ? ++revision : { id: trip.id, payload: toTripPayload(trip), revision, deleted_at: null };
        return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
    });
    vi.stubGlobal('fetch', request);

    const { syncOne } = await import('./sync');
    const { readTrip, writeTrip } = await import('./tripStore');
    await syncOne(trip.id);
    await vi.waitFor(() => expect(readTrip(trip.id)).toMatchObject({ currentWriter: true }));

    writeTrip({ ...trip, title: '같은 기기의 다음 변경' });
    cache.set(syncKey(trip.id), JSON.stringify({ url, revision: 5, dirty: true }));
    await syncOne(trip.id);
    await vi.waitFor(() => expect(JSON.parse(cache.get(syncKey(trip.id))!)).toMatchObject({ revision: 6, dirty: false }));
    expect(request.mock.calls.map(([input]) => new URL(input).pathname).filter(path => path.includes('/rpc/')))
        .toEqual(['/rest/v1/rpc/save_trip', '/rest/v1/rpc/save_trip_v2']);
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
