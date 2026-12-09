import { focusMapPoint, PLACE_FOCUS_ZOOM } from '../lib/mapCamera';
import { useEffect, useId } from 'react';
import { AdvancedMarker, APILoadingStatus, Map as GoogleMap, useMap } from '@vis.gl/react-google-maps';
import { isMapsLoading, useMaps } from '../hooks/useMaps';
import { BASE_MAP_OPTIONS, DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from '../lib/googleMaps';
import type { LatLng } from '../lib/coordinates';
import { LoadingSkeleton } from './LoadingSkeleton';
import { PlaceMarker } from './PlaceMarker';
import type { StopIcon } from '../lib/stopIcons';

export function PlacePositionMap({ position, bias, icon, onSelect, label = '등록 위치 지도' }: {
    position: LatLng | null;
    bias?: LatLng | null;
    icon: { category: StopIcon; color?: string };
    onSelect?: (position: LatLng | null, placeId: string | null) => void;
    label?: string;
}) {
    const { config, status } = useMaps();
    const id = useId();
    if (isMapsLoading(status)) {
        return <LoadingSkeleton label="지도 불러오는 중" shape="map" className="h-48 rounded-xl bg-bg p-3" />;
    }
    if (status !== APILoadingStatus.LOADED) {
        return <p className="rounded-xl bg-bg p-3 text-sm text-muted">{onSelect
            ? '지도에 연결할 수 없습니다. Google 지도 링크나 좌표를 입력해 주세요.'
            : '지도를 불러올 수 없습니다. 아래의 지도 열기로 위치를 확인할 수 있습니다.'}</p>;
    }
    return (
        <section aria-label={label} className="overflow-hidden rounded-xl border border-line">
            {onSelect && <p className="bg-bg px-3 py-2 text-sm text-muted">장소 이름이나 아이콘을 누르면 장소 정보를 가져옵니다. 빈 지점을 누르면 좌표를 선택합니다.</p>}
            <div className="h-48">
                <GoogleMap id={id} mapId={config.mapId} defaultCenter={position ?? bias ?? DEFAULT_MAP_CENTER}
                    defaultZoom={position || bias ? PLACE_FOCUS_ZOOM : DEFAULT_MAP_ZOOM} {...BASE_MAP_OPTIONS} fullscreenControl={false} zoomControl clickableIcons={Boolean(onSelect)}
                    onClick={onSelect ? event => {
                        const { latLng, placeId } = event.detail;
                        if (placeId) event.stop();
                        if (latLng || placeId) onSelect(latLng, placeId ?? null);
                    } : undefined}>
                    <PositionCamera latitude={position?.lat} longitude={position?.lng} />
                    {position && <AdvancedMarker position={position} title={onSelect ? '등록할 위치' : '가져올 장소 위치'} anchorLeft="-50%" anchorTop="-50%"><PlaceMarker icon={icon.category} color={icon.color} /></AdvancedMarker>}
                </GoogleMap>
            </div>
        </section>
    );
}

function PositionCamera({ latitude, longitude }: { latitude?: number; longitude?: number }) {
    const map = useMap();
    useEffect(() => {
        if (!map || latitude === undefined || longitude === undefined) return;
        // 좌표를 고르는 중이므로 이미 웬만큼 확대돼 있으면 확대는 그대로 두고 이동만 합니다.
        focusMapPoint(map, { lat: latitude, lng: longitude }, { minZoom: 13 });
    }, [map, latitude, longitude]);
    return null;
}
