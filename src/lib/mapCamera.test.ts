import { afterEach, describe, expect, it, vi } from 'vitest';
import { focusMapPoint, framePoints, PLACE_FOCUS_ZOOM } from './mapCamera';

// google.maps 의 필요한 부분만 흉내 냅니다.
class Bounds {
    points: { lat: number; lng: number }[] = [];
    extend(point: { lat: number; lng: number }) { this.points.push(point); return this; }
    isEmpty() { return !this.points.length; }
    corner(pick: (values: number[]) => number) {
        const lat = pick(this.points.map(point => point.lat));
        const lng = pick(this.points.map(point => point.lng));
        return { equals: (other: { lat: number; lng: number }) => other.lat === lat && other.lng === lng, lat, lng };
    }
    getNorthEast() { return this.corner(values => Math.max(...values)); }
    getSouthWest() { const { lat, lng } = this.corner(values => Math.min(...values)); return { lat, lng }; }
    getCenter() { return { toJSON: () => this.points[0] }; }
}
class Point {
    constructor(readonly x: number, readonly y: number) {}
}

function fakeMap(zoom: number) {
    return { getZoom: vi.fn(() => zoom), setZoom: vi.fn(), panTo: vi.fn(), setCenter: vi.fn(), fitBounds: vi.fn(), getProjection: () => undefined };
}

vi.stubGlobal('google', { maps: { LatLngBounds: Bounds, Point, event: { addListenerOnce: vi.fn() } } });
afterEach(() => vi.clearAllMocks());

describe('mapCamera', () => {
    it('focusMapPoint는 멀리 보고 있을 때만 확대합니다', () => {
        const far = fakeMap(10);
        focusMapPoint(far as unknown as google.maps.Map, { lat: 1, lng: 2 });
        expect(far.setZoom).toHaveBeenCalledWith(PLACE_FOCUS_ZOOM);
        expect(far.panTo).toHaveBeenCalledWith({ lat: 1, lng: 2 });

        const near = fakeMap(17);
        focusMapPoint(near as unknown as google.maps.Map, { lat: 1, lng: 2 });
        expect(near.setZoom).not.toHaveBeenCalled();
    });

    it('framePoints는 좌표 없는 항목을 건너뛰고 아래 가림 높이만큼 여백을 더합니다', () => {
        const map = fakeMap(10);
        framePoints(map as unknown as google.maps.Map, [{ lat: 1, lng: 1 }, { lat: null, lng: null }, { lat: 2, lng: 3 }], { inset: 100 });
        expect(map.fitBounds).toHaveBeenCalledWith(expect.any(Bounds), { top: 32, right: 32, bottom: 132, left: 32 });
        expect(google.maps.event.addListenerOnce).toHaveBeenCalled();
    });

    it('지도 오른쪽과 아래가 가려지면 선택 위치를 왼쪽 위의 보이는 영역으로 맞춥니다', () => {
        const map = {
            ...fakeMap(4),
            getProjection: () => ({
                fromLatLngToPoint: () => new Point(20, 40),
                fromPointToLatLng: (point: Point) => ({ toJSON: () => ({ lat: point.y, lng: point.x }) }),
            }),
        };
        focusMapPoint(map as unknown as google.maps.Map, { lat: 40, lng: 20 }, { minZoom: 0, rightInset: 320, inset: 64 });
        expect(map.panTo).toHaveBeenCalledWith({ lat: 42, lng: 30 });
        focusMapPoint(map as unknown as google.maps.Map, { lat: 40, lng: 20 }, { minZoom: 0, leftInset: 320, inset: 96 });
        expect(map.panTo).toHaveBeenLastCalledWith({ lat: 43, lng: 10 });
        expect(map.setZoom).not.toHaveBeenCalled();
    });

    it('framePoints는 한 지점뿐이면 기본 확대로 가운데 맞춥니다', () => {
        const map = fakeMap(5);
        framePoints(map as unknown as google.maps.Map, [{ lat: 4, lng: 5 }, { lat: 4, lng: 5 }]);
        expect(map.fitBounds).not.toHaveBeenCalled();
        expect(map.setZoom).toHaveBeenCalledWith(PLACE_FOCUS_ZOOM);
        expect(map.setCenter).toHaveBeenCalledWith({ lat: 4, lng: 5 });
    });
});
