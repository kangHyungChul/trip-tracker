import { useEffect, useId } from 'react';
import { AdvancedMarker, APILoadingStatus, Map as GoogleMap, useMap } from '@vis.gl/react-google-maps';
import { useMaps } from '../hooks/useMaps';
import { BASE_MAP_OPTIONS, DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from '../lib/googleMaps';
import type { LatLng } from '../lib/placeLookup';
import { LoadingSkeleton } from './LoadingSkeleton';
import { CatalogMapPin } from './CatalogMapPin';
import type { StopIcon } from '../lib/stopIcons';

export function PlacePositionMap({ position, bias, icon, onSelect }: {
    position: LatLng | null;
    bias?: LatLng | null;
    icon: { category: StopIcon; color?: string };
    onSelect: (position: LatLng | null, placeId: string | null) => void;
}) {
    const { config, status } = useMaps();
    const id = useId();
    if (status === APILoadingStatus.NOT_LOADED || status === APILoadingStatus.LOADING) {
        return <LoadingSkeleton label="등록 지도 불러오는 중" shape="map" className="h-48 rounded-xl bg-bg p-3" />;
    }
    if (status !== APILoadingStatus.LOADED) {
        return <p className="rounded-xl bg-bg p-3 text-sm text-muted">지도에 연결할 수 없습니다. Google 지도 링크나 좌표를 입력해 주세요.</p>;
    }
    return (
        <section aria-label="등록 위치 지도" className="overflow-hidden rounded-xl border border-line">
            <p className="bg-bg px-3 py-2 text-sm text-muted">장소 이름이나 아이콘을 누르면 장소 정보를 가져옵니다. 빈 지점을 누르면 좌표를 선택합니다.</p>
            <div className="h-48">
                <GoogleMap id={id} mapId={config.mapId} defaultCenter={position ?? bias ?? DEFAULT_MAP_CENTER}
                    defaultZoom={position || bias ? 15 : DEFAULT_MAP_ZOOM} {...BASE_MAP_OPTIONS} fullscreenControl={false} zoomControl clickableIcons
                    onClick={event => {
                        const { latLng, placeId } = event.detail;
                        if (placeId) event.stop();
                        if (latLng || placeId) onSelect(latLng, placeId ?? null);
                    }}>
                    <PositionCamera latitude={position?.lat} longitude={position?.lng} />
                    {position && <AdvancedMarker position={position} title="등록할 위치"><CatalogMapPin {...icon} active={false} /></AdvancedMarker>}
                </GoogleMap>
            </div>
        </section>
    );
}

function PositionCamera({ latitude, longitude }: { latitude?: number; longitude?: number }) {
    const map = useMap();
    useEffect(() => {
        if (!map || latitude === undefined || longitude === undefined) return;
        map.panTo({ lat: latitude, lng: longitude });
        if ((map.getZoom() ?? 0) < 13) map.setZoom(15);
    }, [map, latitude, longitude]);
    return null;
}
