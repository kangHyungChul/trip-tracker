import { useEffect, useId, useState } from 'react';
import { AdvancedMarker, APILoadingStatus, Map as GoogleMap, useMap } from '@vis.gl/react-google-maps';
import { useMaps } from '../hooks/useMaps';
import { BASE_MAP_OPTIONS, DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from '../lib/googleMaps';
import { catalogPlaceMarker, type CatalogPlace } from '../lib/placeCatalog';
import { CatalogMapPin } from './CatalogMapPin';
import { LoadingSkeleton } from './LoadingSkeleton';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';

type MapPlace = Pick<CatalogPlace, 'id' | 'name' | 'lat' | 'lng' | 'category' | 'icon' | 'icon_color'>;

export function CatalogPlacesMap({ places, selectedId, onSelect, label, className }: {
    places: MapPlace[];
    selectedId: string;
    onSelect: (id: string) => void;
    label: string;
    className: string;
}) {
    const { config, status } = useMaps();
    const id = useId();
    const [groupId, setGroupId] = useState<string>();
    if (status === APILoadingStatus.NOT_LOADED || status === APILoadingStatus.LOADING) {
        return <LoadingSkeleton label="지도 불러오는 중" shape="map" className={className + ' bg-bg p-3'} />;
    }
    if (status !== APILoadingStatus.LOADED) {
        return <p className="border-b border-line bg-bg p-4 text-sm text-muted">지도 연결을 확인해 주세요. 장소 목록은 계속 사용할 수 있습니다.</p>;
    }
    const selected = places.find(place => place.id === selectedId);
    const groups = new Map<string, MapPlace[]>();
    for (const place of places) {
        if (place.lat === null || place.lng === null) continue;
        const key = place.lat + ',' + place.lng;
        const group = groups.get(key);
        if (group) group.push(place);
        else groups.set(key, [place]);
    }
    const openedGroup = groupId ? groups.get(groupId) : undefined;
    return (
        <div className={className + ' relative'} aria-label={label}>
            <GoogleMap id={id} mapId={config.mapId} defaultCenter={DEFAULT_MAP_CENTER} defaultZoom={DEFAULT_MAP_ZOOM} {...BASE_MAP_OPTIONS} fullscreenControl={false}>
                <CatalogMapCamera places={places} latitude={selected?.lat} longitude={selected?.lng} />
                {[...groups].map(([key, group]) => {
                    const activePlace = group.find(place => place.id === selectedId);
                    const place = activePlace ?? group[0];
                    if (place.lat === null || place.lng === null) return null;
                    const grouped = group.length > 1;
                    return <AdvancedMarker key={key} position={{ lat: place.lat, lng: place.lng }}
                        title={grouped ? `같은 위치의 장소 ${group.length}개` : place.name}
                        onClick={() => {
                            setGroupId(grouped ? key : undefined);
                            if (!grouped) onSelect(place.id);
                        }} zIndex={activePlace ? 1000 : undefined}>
                        <CatalogMapPin {...catalogPlaceMarker(place)} active={Boolean(activePlace)} count={grouped ? group.length : undefined} />
                    </AdvancedMarker>;
                })}
            </GoogleMap>
            {openedGroup && openedGroup.length > 1 && (
                <section aria-label="같은 위치의 장소" className="absolute right-2 bottom-7 left-2 max-h-36 overflow-auto rounded-lg border border-line bg-paper p-2 shadow-card">
                    <div className="flex items-center justify-between gap-2 px-2">
                        <h3 className="text-sm font-semibold">같은 위치의 장소</h3>
                        <button type="button" className="btn btn-text" onClick={() => setGroupId(undefined)}>닫기</button>
                    </div>
                    {openedGroup.map(place => <button key={place.id} type="button"
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-bg"
                        onClick={() => { setGroupId(undefined); onSelect(place.id); }}>
                        <PlaceCategoryIcon {...catalogPlaceMarker(place)} />{place.name}
                    </button>)}
                </section>
            )}
        </div>
    );
}

function CatalogMapCamera({ places, latitude, longitude }: {
    places: MapPlace[];
    latitude?: number | null;
    longitude?: number | null;
}) {
    const map = useMap();

    useEffect(() => {
        if (!map) return;
        if (latitude != null && longitude != null) {
            map.panTo({ lat: latitude, lng: longitude });
            if ((map.getZoom() ?? 0) < 13) map.setZoom(15);
            return;
        }
        const bounds = new google.maps.LatLngBounds();
        for (const place of places) {
            if (place.lat !== null && place.lng !== null) bounds.extend({ lat: place.lat, lng: place.lng });
        }
        if (bounds.isEmpty()) return;
        if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
            map.setCenter(bounds.getCenter());
            map.setZoom(15);
        } else {
            map.fitBounds(bounds, 32);
        }
    }, [map, places, latitude, longitude]);

    return null;
}

