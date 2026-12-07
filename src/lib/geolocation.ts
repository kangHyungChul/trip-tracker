import type { LatLng } from './coordinates';

const UNAVAILABLE = '이 기기에서는 현재 위치를 사용할 수 없습니다.';
const MESSAGES: Record<number, string> = {
    1: '위치 권한이 허용되지 않았습니다. 브라우저 설정에서 위치 접근을 허용해 주세요.',
    2: '현재 위치를 찾지 못했습니다. 잠시 후 다시 시도해 주세요.',
    3: '현재 위치를 찾는 데 시간이 너무 오래 걸립니다. 잠시 후 다시 시도해 주세요.',
};

/** 기기의 현재 위치. 실패하면 이유(권한·찾기 실패·시간 초과)에 맞는 안내 문구로 거부합니다. */
export function currentLocation(): Promise<LatLng> {
    const geolocation = typeof navigator === 'undefined' ? undefined : navigator.geolocation;
    if (!geolocation) return Promise.reject(new Error(UNAVAILABLE));
    return new Promise((resolve, reject) => geolocation.getCurrentPosition(
        ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
        error => reject(new Error(MESSAGES[error.code] ?? UNAVAILABLE)),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    ));
}
