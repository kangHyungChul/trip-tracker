import { afterEach, expect, it, vi } from 'vitest';
import { GET } from '../../api/resolve-maps-url';

const request = (url: string) => new Request('https://trip-tracker.example/api/resolve-maps-url?url=' + encodeURIComponent(url));
afterEach(() => vi.unstubAllGlobals());

it('공유 주소는 HTTPS에서 확인하고 최종 지도 주소는 요청하지 않는다', async () => {
    const destination = 'https://www.google.com/maps/place/Hakodate';
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 302, headers: { Location: destination } }));
    vi.stubGlobal('fetch', fetch);
    const response = await GET(request('http://maps.app.goo.gl/Example'));
    expect(await response.json()).toEqual({ url: destination });
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith('https://maps.app.goo.gl/Example', expect.objectContaining({ redirect: 'manual' }));
});

it('허용된 공유 링크 형식과 외부 오류의 공개 범위를 확인한다', async () => {
    const fetch = vi.fn().mockRejectedValue(new Error('internal diagnostic'));
    vi.stubGlobal('fetch', fetch);
    expect((await GET(request('https://example.com/map'))).status).toBe(400);
    expect((await GET(request('https://maps.app.goo.gl:8443/Example'))).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
    const response = await GET(request('https://maps.app.goo.gl/Example'));
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('internal diagnostic');
});
