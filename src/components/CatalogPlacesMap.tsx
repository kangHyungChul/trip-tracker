import { focusMapPoint, framePlacePoints } from '../lib/mapCamera';
import { groupByPosition } from '../lib/coordinates';
import { useEffect, useId, useMemo, useState } from 'react';
import { AdvancedMarker, APILoadingStatus, Map as GoogleMap, useMap } from '@vis.gl/react-google-maps';
import { isMapsLoading, useMaps } from '../hooks/useMaps';
import { BASE_MAP_OPTIONS, DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from '../lib/googleMaps';
import { catalogPlaceMarker, type CatalogPlace } from '../lib/placeCatalog';
import { CatalogMapPin } from './CatalogMapPin';
import { LoadingSkeleton } from './LoadingSkeleton';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';
import { MapClusters } from './MapClusters';
import { MAP_DETAIL_ZOOM } from '../lib/mapClusters';

type MapPlace = Pick<CatalogPlace, 'id' | 'name' | 'lat' | 'lng' | 'category' | 'icon' | 'icon_color'>;

const placePosition = ({ lat, lng }: MapPlace) => lat === null || lng === null ? null : { lat, lng };
const groupPosition = ([, [place]]: [string, MapPlace[]]) => placePosition(place);

export function CatalogPlacesMap({ places, selectedId, onSelect, label, className, focusVersion }: {
    places: MapPlace[];
    selectedId: string;
    onSelect: (id: string) => void;
    label: string;
    className: string;
    focusVersion?: number;
}) {
    const { config, status } = useMaps();
    const id = useId();
    const [groupId, setGroupId] = useState<string>();
    const groups = useMemo(() => groupByPosition(places, placePosition), [places]);
    const groupEntries = useMemo(() => [...groups], [groups]);
    if (isMapsLoading(status)) {
        return <LoadingSkeleton label="지도 불러오는 중" shape="map" className={className + ' bg-bg p-3'} />;
    }
    if (status !== APILoadingStatus.LOADED) {
        return <p className="border-b border-line bg-bg p-4 text-sm text-muted">지도 연결을 확인해 주세요. 장소 목록은 계속 사용할 수 있습니다.</p>;
    }
    const selected = places.find(place => place.id === selectedId);
    const openedGroup = groupId ? groups.get(groupId) : undefined;
    return (
        <div className={className + ' relative'} aria-label={label}>
            <GoogleMap id={id} mapId={config.mapId} defaultCenter={DEFAULT_MAP_CENTER} defaultZoom={DEFAULT_MAP_ZOOM} {...BASE_MAP_OPTIONS} fullscreenControl={false}>
                <CatalogMapCamera places={places} latitude={selected?.lat} longitude={selected?.lng} focusVersion={focusVersion} />
                <MapClusters items={groupEntries} positionOf={groupPosition}
                    countOf={([, group]) => group.length} render={([key, group]) => {
                    const activePlace = group.find(place => place.id === selectedId);
                    const place = activePlace ?? group[0];
                    if (place.lat === null || place.lng === null) return null;
                    const grouped = group.length > 1;
                    const selectPin = () => {
                        setGroupId(grouped ? key : undefined);
                        if (!grouped) onSelect(place.id);
                    };
                    return <AdvancedMarker key={key} position={{ lat: place.lat, lng: place.lng }}
                        title={grouped ? `같은 위치의 장소 ${group.length}개` : place.name}
                        onClick={selectPin} zIndex={activePlace ? 1000 : undefined}>
                        <div onClick={event => { event.stopPropagation(); selectPin(); }}>
                            <CatalogMapPin {...catalogPlaceMarker(place)} active={Boolean(activePlace)} count={grouped ? group.length : undefined} />
                        </div>
                    </AdvancedMarker>;
                }} />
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

function CatalogMapCamera({ places, latitude, longitude, focusVersion }: {
    places: MapPlace[];
    latitude?: number | null;
    longitude?: number | null;
    focusVersion?: number;
}) {
    const map = useMap();

    useEffect(() => {
        if (!map) return;
        if (latitude != null && longitude != null) {
            focusMapPoint(map, { lat: latitude, lng: longitude }, MAP_DETAIL_ZOOM);
            return;
        }
        framePlacePoints(map, places);
    }, [map, places, latitude, longitude, focusVersion]);

    return null;
}

