import { useMemo, useState } from 'react';
import type { Candidate, Day, Stop } from '../types';
import type { TripListView } from '../components/TripListSection';
import { candidateMatches, stopMatches } from '../lib/tripSearch';
import { categoryMatches, stopCategory } from '../lib/placeCategories';
import { currentCandidateId } from '../lib/itinerary';

export function useTripListFilter(day: Day | null, visibleStops: Stop[] | undefined, candidates: Candidate[] | undefined, reorder: boolean) {
    const [view, setView] = useState<TripListView>('route');
    const [search, setSearch] = useState('');
    const [categories, setCategories] = useState<Record<TripListView, string[]>>({ route: [], candidates: [] });
    const category = categories[view];
    const query = search.trim();
    const searchPins = useMemo(() => {
        if ((!query && !category.length) || !day || reorder) return undefined;
        const stops = visibleStops ?? day.stops;
        if (view === 'route') {
            return new Set(stops.filter((stop, index) => categoryMatches(stopCategory(stop), category)
                && (!query || stopMatches(stop, query) || stopMatches(day.stops[index], query))).map(stop => stop.id));
        }
        const matchingCandidates = new Set((candidates ?? []).filter(candidate => categoryMatches(candidate.category, category)
            && (!query || candidateMatches(candidate, query))).map(candidate => candidate.id));
        for (const stop of stops) {
            const candidateId = currentCandidateId(stop);
            if (candidateId && matchingCandidates.has(candidateId)) matchingCandidates.add(stop.id);
        }
        return matchingCandidates;
    }, [category, day, query, reorder, candidates, view, visibleStops]);
    return { view, setView, search, setSearch, categories, setCategories, category, searchPins };
}
