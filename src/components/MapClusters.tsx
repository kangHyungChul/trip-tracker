import { Fragment, useCallback, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { AdvancedMarker, useMap } from '@vis.gl/react-google-maps';
import type { LatLng } from '../lib/coordinates';
import { clusterMapPoints, MAP_DETAIL_ZOOM } from '../lib/mapClusters';
import { DEFAULT_MAP_ZOOM } from '../lib/googleMaps';

export function MapClusters<T>({ items, positionOf, countOf, render }: {
    items: readonly T[];
    positionOf: (item: T) => LatLng | null;
    countOf?: (item: T) => number;
    render: (item: T) => ReactNode;
}) {
    const map = useMap();
    const subscribe = useCallback((update: () => void) => {
        const zoom = map?.addListener('zoom_changed', update);
        const idle = map?.addListener('idle', update);
        return () => { zoom?.remove(); idle?.remove(); };
    }, [map]);
    const getZoom = useCallback(() => Math.floor(map?.getZoom() ?? DEFAULT_MAP_ZOOM), [map]);
    const zoom = useSyncExternalStore(subscribe, getZoom, () => DEFAULT_MAP_ZOOM);
    const getBoundsKey = useCallback(() => map?.getBounds()?.toUrlValue(6) ?? '', [map]);
    const boundsKey = useSyncExternalStore(subscribe, getBoundsKey, () => '');
    const visible = useMemo(() => {
        if (!boundsKey) return items;
        const [south, west, north, east] = boundsKey.split(',').map(Number);
        return items.filter(item => {
            const point = positionOf(item);
            return point && point.lat >= south && point.lat <= north
                && (west <= east ? point.lng >= west && point.lng <= east : point.lng >= west || point.lng <= east);
        });
    }, [items, boundsKey, positionOf]);
    const clusters = useMemo(() => zoom < MAP_DETAIL_ZOOM ? clusterMapPoints(visible, zoom, positionOf) : [], [visible, zoom, positionOf]);
    if (zoom >= MAP_DETAIL_ZOOM) return <>{visible.map(render)}</>;
    return <>{clusters.map(cluster => {
        if (cluster.items.length === 1) return <Fragment key={cluster.key}>{render(cluster.items[0])}</Fragment>;
        const count = countOf ? cluster.items.reduce((total, item) => total + countOf(item), 0) : cluster.items.length;
        return <AdvancedMarker key={cluster.key} position={cluster.position} title={`장소 ${count}곳 · 확대`}
            anchorLeft="-50%" anchorTop="-50%" zIndex={600}
            onClick={() => { map?.setZoom(Math.min(MAP_DETAIL_ZOOM, zoom + 2)); map?.panTo(cluster.position); }}>
            <span className="grid size-11 place-items-center rounded-full border-2 border-paper bg-ink px-1 text-xs font-bold text-white shadow-md">{count}</span>
        </AdvancedMarker>;
    })}</>;
}
