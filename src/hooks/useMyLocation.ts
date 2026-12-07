// 지도 '내 위치' 버튼 공통 동작: 현재 위치를 찾아 지도를 옮기고, 위치 표시용 좌표를 보관합니다.

import { useState } from 'react';
import type { LatLng } from '../lib/coordinates';
import { currentLocation } from '../lib/geolocation';
import { focusMapPoint } from '../lib/mapCamera';

export function useMyLocation() {
    const [position, setPosition] = useState<LatLng | null>(null);
    const [locating, setLocating] = useState(false);
    /** 실패하면 안내 문구가 담긴 Error 를 던집니다. (화면마다 알림 방식이 달라 호출한 쪽에서 표시) */
    const locate = async (map: google.maps.Map | null | undefined, inset = 0) => {
        setLocating(true);
        try {
            const point = await currentLocation();
            setPosition(point);
            if (map) focusMapPoint(map, point, { inset });
            return point;
        } finally {
            setLocating(false);
        }
    };
    return { position, locating, locate };
}
