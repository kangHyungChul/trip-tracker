import type { LatLng } from './coordinates';

export function getCurrentPosition(options: PositionOptions, unavailable: string, denied: string): Promise<LatLng> {
    const geolocation = typeof navigator === 'undefined' ? undefined : navigator.geolocation;
    if (!geolocation) return Promise.reject(new Error(unavailable));
    return new Promise((resolve, reject) => geolocation.getCurrentPosition(
        ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
        () => reject(new Error(denied)),
        options,
    ));
}
