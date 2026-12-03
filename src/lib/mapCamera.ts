import type { LatLng } from './coordinates';

export function focusMapPoint(map: google.maps.Map, position: LatLng, minimumZoom: number) {
    map.panTo(position);
    if ((map.getZoom() ?? 0) < minimumZoom) map.setZoom(15);
}

export function framePlacePoints(map: google.maps.Map, points: Iterable<{ lat: number | null; lng: number | null }>) {
    const bounds = new google.maps.LatLngBounds();
    for (const { lat, lng } of points) {
        if (lat !== null && lng !== null) bounds.extend({ lat, lng });
    }
    if (bounds.isEmpty()) return;
    if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
        map.setCenter(bounds.getCenter());
        map.setZoom(15);
    } else {
        map.fitBounds(bounds, 32);
    }
}
