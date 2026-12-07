import { useEffect } from 'react';
import { useMap } from '@vis.gl/react-google-maps';
import { frameBounds } from '../lib/mapCamera';
import { PRIMARY_COLOR } from './mapPresentation';

/** '내 주변 검색' 반경 원. 그려질 때 원 전체가 보이도록 지도를 맞춥니다. */
export function NearbyCircle({ area }: { area?: { lat: number; lng: number; radius: number } }) {
    const map = useMap();
    useEffect(() => {
        if (!map || !area) return;
        const circle = new google.maps.Circle({
            map, center: { lat: area.lat, lng: area.lng }, radius: area.radius,
            fillColor: PRIMARY_COLOR, fillOpacity: 0.1, strokeColor: PRIMARY_COLOR, strokeOpacity: 0.7, strokeWeight: 1, clickable: false,
        });
        const bounds = circle.getBounds();
        if (bounds) frameBounds(map, bounds);
        return () => circle.setMap(null);
    }, [map, area]);
    return null;
}
