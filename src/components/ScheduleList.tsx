import type { ComponentProps } from 'react';
import type { Stop } from '../types';
import { HoursSummary, VehicleLeg } from './ScheduleExtras';
import { EmptyList } from './common';
import { StopCard } from './StopCard';
import type { RouteResult } from '../lib/routeRequests';

interface Props extends Pick<ComponentProps<typeof StopCard>, 'onFocus' | 'onToggleDone' | 'onDetail'> {
    date: string;
    stops: Stop[];
    matchingIds?: ReadonlySet<string>;
    routeResults?: RouteResult[];
    selectedId: string;
}

export function ScheduleList({ date, stops, matchingIds, routeResults, selectedId, ...cardActions }: Props) {
    const matches = stops.flatMap((stop, index) => {
        return !matchingIds || matchingIds.has(stop.id) ? [{ stop, index }] : [];
    });
    if (!matches.length) return <EmptyList>
        {stops.length ? '검색 결과가 없습니다.' : '아직 장소가 없습니다. ‘장소 추가’로 일정을 채우세요.'}
    </EmptyList>;

    return <ol aria-label="날짜별 방문 순서" className="grid list-none gap-1.5 p-0">
        {matches.map(({ stop, index }) => {
            const previous = stops[index - 1];
            const leg = routeResults?.find(result => result.batch.start < index && result.batch.end >= index);
            const duration = leg?.data?.legs[index - 1 - leg.batch.start]?.durationMillis;
            return <li key={stop.id} className="min-w-0">
                {previous && (!matchingIds || matchingIds.has(previous.id)) && <VehicleLeg origin={previous} destination={stop} durationMillis={duration} />}
                <StopCard {...cardActions} stop={stop} number={index + 1} selected={stop.id === selectedId}
                    extras={<HoursSummary stop={stop} date={date} compact />} />
            </li>;
        })}
    </ol>;
}
