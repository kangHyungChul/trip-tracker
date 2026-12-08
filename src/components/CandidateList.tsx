import type { Stop, Trip } from '../types';
import { currentCandidateId, isScheduledFrom } from '../lib/itinerary';
import { candidateMatches } from '../lib/tripSearch';
import { categoryMatches } from '../lib/placeCategories';
import { EmptyList } from './common';
import { CandidateCard } from './CandidateCard';

export function CandidateList({ trip, stops = [], search, category = [], selectedId, onFocus, onDetail, onSchedule, canSchedule }: {
    trip: Trip;
    stops?: Stop[];
    search: string;
    category?: readonly string[];
    selectedId: string;
    onFocus: (id: string) => void;
    onDetail?: (id: string) => void;
    onSchedule?: (id: string) => void;
    canSchedule?: (id: string) => boolean;
}) {
    const candidates = trip.candidates ?? [];
    const filtered = candidates.filter(candidate => categoryMatches(candidate.category, category) && candidateMatches(candidate, search));
    const destinations = new Map<string, string>();
    for (const stop of stops) {
        const id = currentCandidateId(stop);
        if (id && !destinations.has(id)) destinations.set(id, stop.id);
    }
    const selectedStop = stops.find(stop => stop.id === selectedId);
    const selectedCandidateId = (selectedStop && currentCandidateId(selectedStop)) ?? selectedId;

    return <>
        <p className="mb-3 text-xs text-muted">날짜와 상관없이 여행 전체에서 함께 쓰는 목록입니다.</p>
        {filtered.length ? filtered.map(candidate => (
            <CandidateCard key={candidate.id} candidate={candidate} selected={candidate.id === selectedCandidateId}
                onFocus={id => onFocus(destinations.get(id) ?? id)} onDetail={onDetail}
                onSchedule={canSchedule?.(candidate.id) === false ? undefined : onSchedule}
                scheduled={trip.days.some(day => isScheduledFrom(day.stops, candidate.id))} />
        )) : <EmptyList>{candidates.length ? '검색된 후보가 없습니다.' : '아직 장소 후보가 없습니다. ‘후보 추가’로 모아보세요.'}</EmptyList>}
    </>;
}
