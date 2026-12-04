import { useEffect, useState } from 'react';
import type { Trip } from '../types';
import { memberAuthConfigured } from '../lib/memberAuth';
import type { CatalogPlace } from '../lib/placeCatalog';
import { fetchTripCatalogPlaces, tripCatalogReferences, type TripCatalogReference } from '../lib/tripCatalog';

const noPlaces = new Map<string, CatalogPlace>();

export function useTripCatalog(trip: Trip) {
    const key = JSON.stringify(tripCatalogReferences(trip));
    const [loaded, setLoaded] = useState<{ key: string; places: ReadonlyMap<string, CatalogPlace> }>();
    useEffect(() => {
        if (!memberAuthConfigured) return;
        let active = true;
        const references = JSON.parse(key) as TripCatalogReference[];
        void fetchTripCatalogPlaces(references).then(
            places => { if (active) setLoaded({ key, places }); },
            () => { if (active) setLoaded({ key, places: noPlaces }); },
        );
        return () => { active = false; };
    }, [key]);
    return { places: loaded?.key === key ? loaded.places : noPlaces, loading: memberAuthConfigured && loaded?.key !== key };
}
