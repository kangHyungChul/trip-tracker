import { useEffect, useMemo, useState } from 'react';
import type { Trip } from '../types';
import { memberAuthConfigured } from '../lib/memberAuth';
import type { CatalogPlace } from '../lib/placeCatalog';
import { fetchTripCatalogPlaces, matchTripCatalogPlaces, tripCatalogLookup, tripCatalogReferences } from '../lib/tripCatalog';

const emptyRows: readonly CatalogPlace[] = [];

export function useTripCatalog({ days, candidates }: Trip) {
    const references = useMemo(() => tripCatalogReferences({ days, candidates }), [days, candidates]);
    const lookupKey = useMemo(() => JSON.stringify(tripCatalogLookup(references)), [references]);
    const [loaded, setLoaded] = useState<{ key: string; rows: readonly CatalogPlace[] }>();
    const rows = loaded?.rows ?? emptyRows;
    const places = useMemo(() => matchTripCatalogPlaces(references, rows), [references, rows]);
    useEffect(() => {
        if (!memberAuthConfigured || lookupKey === '[[],[]]') return;
        const request = JSON.parse(lookupKey) as ReturnType<typeof tripCatalogLookup>;
        let active = true;
        const timer = window.setTimeout(() => {
            void fetchTripCatalogPlaces(request).then(
                rows => { if (active) setLoaded({ key: lookupKey, rows }); },
                () => { if (active) setLoaded(previous => ({ key: lookupKey, rows: previous?.rows ?? emptyRows })); },
            );
        }, 200);
        return () => { active = false; window.clearTimeout(timer); };
    }, [lookupKey]);
    return { places, loading: memberAuthConfigured && lookupKey !== '[[],[]]' && loaded?.key !== lookupKey };
}
