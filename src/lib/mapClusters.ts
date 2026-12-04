import type { LatLng } from './coordinates';

export const MAP_DETAIL_ZOOM = 13;
const CELL_SIZE = 72;

export function clusterMapPoints<T>(items: readonly T[], zoom: number, locate: (item: T) => LatLng | null) {
    const cells = new Map<string, { items: T[]; latitude: number; longitude: number }>();
    const worldSize = 256 * 2 ** Math.max(0, Math.floor(zoom));
    for (const item of items) {
        const position = locate(item);
        if (!position) continue;
        const sin = Math.sin(Math.max(-85, Math.min(85, position.lat)) * Math.PI / 180);
        const x = (position.lng + 180) / 360 * worldSize;
        const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * worldSize;
        const key = Math.floor(x / CELL_SIZE) + ':' + Math.floor(y / CELL_SIZE);
        const cell = cells.get(key);
        if (cell) {
            cell.items.push(item);
            cell.latitude += position.lat;
            cell.longitude += position.lng;
        } else {
            cells.set(key, { items: [item], latitude: position.lat, longitude: position.lng });
        }
    }
    return [...cells].map(([key, cell]) => ({
        key,
        items: cell.items,
        position: { lat: cell.latitude / cell.items.length, lng: cell.longitude / cell.items.length },
    }));
}
