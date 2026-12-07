// 지도 화면 이동 도우미. 여행 지도·장소 탐색·관리자 지도가 같은 규칙으로 움직이도록 한 곳에 모읍니다.
//  - inset: 지도 아래쪽이 바텀시트에 가려진 높이(px). 대상이 '보이는 영역' 가운데에 오도록 보정합니다.

import type { LatLng } from './coordinates';

/** 한 장소를 보여 줄 때의 기본 확대 단계 */
export const PLACE_FOCUS_ZOOM = 15;
/** 여러 장소를 맞춰 보여 줄 때 이보다 더 확대하지 않습니다. (아주 가까운 장소들이 과하게 확대되는 것 방지) */
const MAX_FRAME_ZOOM = 16;

/**
 * 시트(아래)·상세 패널(왼쪽·오른쪽)이 가린 만큼 지도 중심을 옮겨 위치를 보이는 영역 가운데에 맞춥니다.
 */
function shiftForInset(map: google.maps.Map, position: LatLng, inset = 0, rightInset = 0, leftInset = 0): LatLng {
    const projection = map.getProjection();
    const zoom = map.getZoom();
    if ((!inset && !rightInset && !leftInset) || !projection || zoom === undefined) return position;
    // fromLatLngToPoint: 위경도 → ‘세계 좌표’(확대 0 기준 픽셀). 확대 z 에서는 화면 픽셀 = 세계 좌표 × 2^z
    const point = projection.fromLatLngToPoint(position);
    if (!point) return position;
    const scale = 2 * 2 ** zoom;
    const shifted = new google.maps.Point(point.x + (rightInset - leftInset) / scale, point.y + inset / scale);
    return projection.fromPointToLatLng(shifted)?.toJSON() ?? position;
}

/**
 * 한 지점으로 이동합니다. 지금 확대가 minZoom 보다 작을 때만 zoom 으로 확대합니다.
 * (이미 가까이 보고 있으면 사용자가 맞춘 확대를 유지)
 */
export function focusMapPoint(map: google.maps.Map, position: LatLng, { minZoom = PLACE_FOCUS_ZOOM, zoom = PLACE_FOCUS_ZOOM, inset = 0, rightInset = 0, leftInset = 0 } = {}) {
    // 확대를 먼저 맞춘 뒤, 그 확대 수준 기준으로 가려지지 않는 위치로 이동합니다.
    if ((map.getZoom() ?? 0) < minZoom) map.setZoom(zoom);
    map.panTo(shiftForInset(map, position, inset, rightInset, leftInset));
}

type Padding = number | { top: number; right: number; bottom: number; left: number };

/**
 * 여러 지점이 모두 보이도록 맞춥니다. 좌표가 없는 항목(null)은 건너뜁니다.
 * 모든 지점이 한 곳이면 그 지점을 기본 확대로 보여 줍니다.
 * @param maxZoom 지점들이 아주 가까우면 지나치게 확대되므로, 이동이 끝난 뒤 이 단계로 제한합니다.
 */
export function framePoints(map: google.maps.Map, points: Iterable<{ lat: number | null; lng: number | null }>,
    { padding = 32, inset = 0, maxZoom = MAX_FRAME_ZOOM }: { padding?: Padding; inset?: number; maxZoom?: number } = {}) {
    const bounds = new google.maps.LatLngBounds();
    for (const { lat, lng } of points) {
        if (lat !== null && lng !== null) bounds.extend({ lat, lng });
    }
    if (bounds.isEmpty()) return;
    if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
        map.setZoom(PLACE_FOCUS_ZOOM);
        map.setCenter(shiftForInset(map, bounds.getCenter().toJSON(), inset));
        return;
    }
    frameBounds(map, bounds, { padding, inset, maxZoom });
}

/** 영역(bounds) 전체가 보이도록 맞춥니다. 아래가 가려져 있으면 그만큼 아래 여백을 더합니다. */
export function frameBounds(map: google.maps.Map, bounds: google.maps.LatLngBounds | google.maps.LatLngBoundsLiteral,
    { padding = 32, inset = 0, maxZoom }: { padding?: Padding; inset?: number; maxZoom?: number } = {}) {
    const edges = typeof padding === 'number' ? { top: padding, right: padding, bottom: padding, left: padding } : padding;
    map.fitBounds(bounds, { ...edges, bottom: edges.bottom + inset });
    if (maxZoom !== undefined) {
        google.maps.event.addListenerOnce(map, 'idle', () => {
            if ((map.getZoom() ?? 0) > maxZoom) map.setZoom(maxZoom);
        });
    }
}
