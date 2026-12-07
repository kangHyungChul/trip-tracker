import { focusMapPoint, framePoints } from '../lib/mapCamera';
import { groupByPosition } from '../lib/coordinates';
import { useEffect, useEffectEvent, useId, useMemo, useState } from 'react';
import { AdvancedMarker, APILoadingStatus, InfoWindow, Map as GoogleMap, useMap } from '@vis.gl/react-google-maps';
import { isMapsLoading, useMaps } from '../hooks/useMaps';
import { BASE_MAP_OPTIONS, DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from '../lib/googleMaps';
import { catalogPlaceMarker, type CatalogPlace } from '../lib/placeCatalog';
import { PlaceMarker } from './PlaceMarker';
import { SamePlaceList } from './SamePlaceList';
import { LoadingSkeleton } from './LoadingSkeleton';
import { MapClusters } from './MapClusters';

type MapPlace = Pick<CatalogPlace, 'id' | 'name' | 'lat' | 'lng' | 'category' | 'icon' | 'icon_color'>;

const placePosition = ({ lat, lng }: MapPlace) => lat === null || lng === null ? null : { lat, lng };
const groupPosition = ([, [place]]: [string, MapPlace[]]) => placePosition(place);

export function CatalogPlacesMap({ places, selectedId, onSelect, label, className, focusVersion, bottomInset = 0 }: {
    places: MapPlace[];
    selectedId: string;
    onSelect: (id: string) => void;
    label: string;
    className: string;
    focusVersion?: number;
    bottomInset?: number;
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
            <GoogleMap id={id} mapId={config.mapId} defaultCenter={DEFAULT_MAP_CENTER} defaultZoom={DEFAULT_MAP_ZOOM} {...BASE_MAP_OPTIONS} fullscreenControl={false}
                onClick={() => setGroupId(undefined)}>
                <CatalogMapCamera places={places} latitude={selected?.lat} longitude={selected?.lng} focusVersion={focusVersion} bottomInset={bottomInset} />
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
                    const marker = catalogPlaceMarker(place);
                    return <AdvancedMarker key={key} position={{ lat: place.lat, lng: place.lng }}
                        title={grouped ? `같은 위치의 장소 ${group.length}개` : place.name}
                        onClick={selectPin} anchorLeft="-50%" anchorTop="-50%" zIndex={activePlace ? 1000 : grouped ? 550 : 100}>
                        <div onClick={event => { event.stopPropagation(); selectPin(); }}>
                            <PlaceMarker icon={marker.category} color={marker.color} selected={Boolean(activePlace)} count={group.length} />
                        </div>
                    </AdvancedMarker>;
                }} />
                {openedGroup && openedGroup.length > 1 && openedGroup[0].lat !== null && openedGroup[0].lng !== null && (
                    <InfoWindow position={{ lat: openedGroup[0].lat, lng: openedGroup[0].lng }} pixelOffset={[0, -18]} shouldFocus={false} disableAutoPan={bottomInset > 0}
                        headerContent={<strong className="text-sm">같은 위치의 장소 {openedGroup.length}곳</strong>}
                        onCloseClick={() => setGroupId(undefined)}>
                        <SamePlaceList items={openedGroup.map(place => ({ id: place.id, label: place.name, icon: catalogPlaceMarker(place).category }))}
                            selectedId={selectedId} onPick={id => { setGroupId(undefined); onSelect(id); }} />
                    </InfoWindow>
                )}
            </GoogleMap>
        </div>
    );
}

function CatalogMapCamera({ places, latitude, longitude, focusVersion, bottomInset }: {
    places: MapPlace[];
    latitude?: number | null;
    longitude?: number | null;
    focusVersion?: number;
    bottomInset: number;
}) {
    const map = useMap();

    const positionCamera = useEffectEvent(() => {
        if (!map) return;
        if (latitude != null && longitude != null) {
            focusMapPoint(map, { lat: latitude, lng: longitude }, { inset: bottomInset });
            return;
        }
        framePoints(map, places, { inset: bottomInset });
    });
    useEffect(() => { positionCamera(); }, [map, places, latitude, longitude, focusVersion]);

    return null;
}

