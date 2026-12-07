// Google Maps 배포 설정과 공용 지도 옵션.

const DEMO_MAP_ID = 'DEMO_MAP_ID';

export const DEFAULT_MAP_CENTER = { lat: 35.5, lng: 132 };
export const DEFAULT_MAP_ZOOM = 5;
export const PLACE_MAP_ZOOM = 11;

export const BASE_MAP_OPTIONS = {
    gestureHandling: 'greedy',
    scrollwheel: true,
    mapTypeControl: false,
    streetViewControl: false,
    zoomControl: false,
    fullscreenControl: true,
    cameraControl: false,
    clickableIcons: false,
    backgroundColor: '#e2e9df',
} satisfies google.maps.MapOptions;

export interface GoogleMapsConfig {
    apiKey: string;
    mapId: string;
}

export const googleMapsConfig: GoogleMapsConfig = {
    apiKey: (import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '').trim(),
    mapId: (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID ?? '').trim() || DEMO_MAP_ID,
};
