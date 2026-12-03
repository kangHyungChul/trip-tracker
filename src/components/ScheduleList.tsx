import { Fragment, type ComponentProps } from 'react';
import type { Candidate, Day, Stop } from '../types';
import { stopMatches } from '../lib/tripSearch';
import { ScheduleExtras, VehicleLeg } from './ScheduleExtras';
import { EmptyList } from './common';
import { StopCard } from './StopCard';

interface Props extends Pick<ComponentProps<typeof StopCard>, 'onFocus' | 'onToggleDone' | 'onDetail' | 'onEdit' | 'onDelete'> {
    day: Day;
    stops: Stop[];
    candidateMap: ReadonlyMap<string, Candidate>;
    search: string;
    selectedId: string;
    timeZone?: string;
    onChoose: (stopId: string, candidateId: string) => void;
}

export function ScheduleList({ day, stops, candidateMap, search, selectedId, timeZone, onChoose, ...cardActions }: Props) {
    const matches = stops.flatMap((stop, index) => {
        const original = day.stops[index];
        return stopMatches(stop, search) || (original !== stop && stopMatches(original, search)) ? [{ stop, original, index }] : [];
    });
    if (!matches.length) return <EmptyList>
        {stops.length ? '검색 결과가 없습니다.' : '아직 장소가 없습니다. ‘장소 추가’로 일정을 채우세요.'}
    </EmptyList>;

    return matches.map(({ stop, original, index }) => {
        const previous = stops[index - 1];
        const linked = (original.candidateIds ?? []).flatMap(id => {
            const candidate = candidateMap.get(id);
            return candidate ? [candidate] : [];
        });
        return <Fragment key={stop.id}>
            {previous && <VehicleLeg origin={previous} destination={stop} />}
            <StopCard {...cardActions} stop={stop} number={index + 1} selected={stop.id === selectedId}
                extras={<ScheduleExtras stop={stop} original={original} date={day.date} timeZone={timeZone}
                    candidates={linked} onChoose={id => onChoose(stop.id, id)} />} />
        </Fragment>;
    });
}
