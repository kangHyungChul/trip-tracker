import { useEffect, useRef, useState, type RefObject } from 'react';
import { getCurrentPosition } from '../lib/geolocation';
import { framePlacePoints } from '../lib/mapCamera';
import { errorMessage } from '../lib/errors';
import { memberAuthConfigured } from '../lib/memberAuth';
import { findCatalogPlaces, type PlaceResult, type SearchArea } from '../lib/placeCatalog';
import { ALL_CATALOG_REGIONS, type CatalogRegionFilter } from '../lib/catalogRegions';
import type { LatLng } from '../lib/coordinates';

type Bounds = Extract<SearchArea, { south: number }>;
type SearchMode = { mode: 'viewport' } | { mode: 'keyword' } | { mode: 'nearby'; radius: number; center?: LatLng };

export function currentLocation() {
    return getCurrentPosition({ enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
        '기기에서 현재 위치를 지원하지 않습니다.', '기기의 위치 권한을 확인해 주세요.');
}

export function usePlaceSearch(map: RefObject<google.maps.Map | undefined>, viewport: Bounds | undefined,
    waitForViewport: boolean, initialPosition: LatLng | undefined, onSelectionChange: (id: string | undefined) => void) {
    const sequence = useRef(0);
    const [initialized, setInitialized] = useState(false);
    const [mode, setMode] = useState<SearchMode['mode']>('viewport');
    const [searchedViewport, setSearchedViewport] = useState<Bounds>();
    const [submittedKeyword, setSubmittedKeyword] = useState('');
    const [nearbyArea, setNearbyArea] = useState<(LatLng & { radius: number })>();
    const [places, setPlaces] = useState<PlaceResult[]>([]);
    const [loading, setLoading] = useState(memberAuthConfigured);
    const [status, setStatus] = useState('');
    const [error, setError] = useState('');

    const lat = initialPosition?.lat;
    const lng = initialPosition?.lng;
    useEffect(() => {
        if (!memberAuthConfigured || initialized || (waitForViewport && !viewport)) return;
        const area = viewport ?? (lat !== undefined && lng !== undefined
            ? { south: Math.max(-90, lat - 0.15), north: Math.min(90, lat + 0.15), west: lng - 0.2, east: lng + 0.2 }
            : undefined);
        const request = ++sequence.current;
        void findCatalogPlaces('', [], area).then(results => {
            if (sequence.current === request) {
                setPlaces(results);
                setSearchedViewport(viewport);
            }
        }).catch(() => {
            if (sequence.current === request) setError('공개 장소를 불러오지 못했습니다.');
        }).finally(() => {
            if (sequence.current !== request) return;
            setLoading(false);
            setInitialized(true);
        });
        return () => { sequence.current += 1; };
    }, [initialized, lat, lng, viewport, waitForViewport]);

    async function runSearch(search: SearchMode, keyword: string, category: readonly string[], region: CatalogRegionFilter) {
        const request = ++sequence.current;
        setLoading(true);
        setError('');
        setStatus('');
        try {
            let area: SearchArea | undefined;
            if (search.mode === 'viewport') area = map.current?.getBounds()?.toJSON() ?? viewport;
            if (search.mode === 'nearby') {
                const point = search.center ?? await currentLocation();
                if (request !== sequence.current) return;
                area = { center_lat: point.lat, center_lng: point.lng, radius_m: search.radius };
            }
            const results = await findCatalogPlaces(keyword, category, area, search.mode === 'nearby' ? ALL_CATALOG_REGIONS : region);
            if (request !== sequence.current) return;
            setPlaces(results);
            if (search.mode === 'viewport' && area && 'south' in area) setSearchedViewport(area);
            setMode(search.mode);
            setSubmittedKeyword(keyword);
            if (search.mode !== 'viewport' && map.current) framePlacePoints(map.current, results.map(({ place }) => place));
            setInitialized(true);
            onSelectionChange(undefined);
            if (area && 'radius_m' in area) {
                setNearbyArea({ lat: area.center_lat, lng: area.center_lng, radius: area.radius_m });
                setStatus('내 위치에서 반경 ' + (area.radius_m === 1000 ? '1km' : area.radius_m + 'm') + ' · 직선거리');
            } else {
                setNearbyArea(undefined);
            }
            return true;
        } catch (problem) {
            if (request === sequence.current) setError(errorMessage(problem, '장소를 검색하지 못했습니다.'));
        } finally {
            if (request === sequence.current) setLoading(false);
        }
    }
    return { places, initialized, nearbyArea, mode, searchedViewport, submittedKeyword, loading, status, error, setError, runSearch };
}
