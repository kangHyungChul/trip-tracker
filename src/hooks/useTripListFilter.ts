import { useCatalogCategories } from './useCatalogCategories';
import { useMemo } from 'react';
import { isStringList, useUrlJson, useUrlText } from './useHashRoute';
import type { Candidate, Day, Stop } from '../types';
import type { TripListView } from '../components/TripListSection';
import { candidateMatches, stopMatches } from '../lib/tripSearch';
import { categoryMatches, stopCategory } from '../lib/placeCategories';
import { currentCandidateId } from '../lib/itinerary';

const emptyCategories: Record<TripListView, string[]> = { route: [], candidates: [] };

export function useTripListFilter(day: Day | null, visibleStops: Stop[] | undefined, candidates: Candidate[] | undefined, reorder: boolean) {
    const [view, setView] = useUrlJson<TripListView>('view', 'route', value => value === 'route' || value === 'candidates');
    const [search, setSearch] = useUrlText('q', '', true);
    const [categories, setCategories] = useUrlJson('categories', emptyCategories, value => !!value && typeof value === 'object'
        && 'route' in value && 'candidates' in value && isStringList(value.route) && isStringList(value.candidates), true);
    const category = categories[view];
    const query = search.trim();
    const categoryGroups = useCatalogCategories();
    const searchPins = useMemo(() => {
        if ((!query && !category.length) || !day || reorder) return undefined;
        const stops = visibleStops ?? day.stops;
        if (view === 'route') {
            return new Set(stops.filter((stop, index) => categoryMatches(stopCategory(stop), category, categoryGroups)
                && (!query || stopMatches(stop, query) || stopMatches(day.stops[index], query))).map(stop => stop.id));
        }
        const matchingCandidates = new Set((candidates ?? []).filter(candidate => categoryMatches(candidate.category, category, categoryGroups)
            && (!query || candidateMatches(candidate, query))).map(candidate => candidate.id));
        for (const stop of stops) {
            const candidateId = currentCandidateId(stop);
            if (candidateId && matchingCandidates.has(candidateId)) matchingCandidates.add(stop.id);
        }
        return matchingCandidates;
    }, [category, day, query, reorder, candidates, view, visibleStops, categoryGroups]);
    return { view, setView, search, setSearch, categories, setCategories, category, searchPins };
}
