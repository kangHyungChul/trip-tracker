import { isRecord } from './record.js';

export interface LatLng {
    lat: number;
    lng: number;
}

export function isLatLng(value: unknown): value is LatLng {
    return isRecord(value)
        && typeof value.lat === 'number' && Math.abs(value.lat) <= 90
        && typeof value.lng === 'number' && Math.abs(value.lng) <= 180;
}

export function parseCoordinateFields(lat: string, lng: string): LatLng | null {
    if (!lat.trim() || !lng.trim()) return null;
    const point = { lat: Number(lat), lng: Number(lng) };
    return isLatLng(point) ? point : null;
}

export const positionKey = ({ lat, lng }: LatLng) => `${lat},${lng}`;

export function distanceKilometers(start: LatLng, end: LatLng) {
    const radians = Math.PI / 180;
    const latitude = (end.lat - start.lat) * radians;
    const longitude = (end.lng - start.lng) * radians;
    const arc = Math.sin(latitude / 2) ** 2
        + Math.cos(start.lat * radians) * Math.cos(end.lat * radians) * Math.sin(longitude / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(Math.min(1, arc)));
}

export function groupByPosition<T>(items: readonly T[], positionOf: (item: T) => LatLng | null) {
    const groups = new Map<string, T[]>();
    for (const item of items) {
        const position = positionOf(item);
        if (!position) continue;
        const key = positionKey(position);
        const group = groups.get(key);
        if (group) group.push(item);
        else groups.set(key, [item]);
    }
    return groups;
}
