import { Fragment, type ComponentProps } from 'react';
import type { Day, Stop } from '../types';
import { ScheduleExtras, VehicleLeg } from './ScheduleExtras';
import { EmptyList } from './common';
import { StopCard } from './StopCard';
import type { RouteResult } from '../lib/routeRequests';

interface Props extends Pick<ComponentProps<typeof StopCard>, 'onFocus' | 'onToggleDone' | 'onDetail'> {
    day: Day;
    stops: Stop[];
    matchingIds?: ReadonlySet<string>;
    routeResults?: RouteResult[];
    selectedId: string;
    timeZone?: string;
}

export function ScheduleList({ day, stops, matchingIds, routeResults, selectedId, timeZone, ...cardActions }: Props) {
    const matches = stops.flatMap((stop, index) => {
        return !matchingIds || matchingIds.has(stop.id) ? [{ stop, index }] : [];
    });
    if (!matches.length) return <EmptyList>
        {stops.length ? '검색 결과가 없습니다.' : '아직 장소가 없습니다. ‘장소 추가’로 일정을 채우세요.'}
    </EmptyList>;

    return matches.map(({ stop, index }) => {
        const previous = stops[index - 1];
        const leg = routeResults?.find(result => result.batch.start < index && result.batch.end >= index);
        const duration = leg?.data?.legs[index - 1 - leg.batch.start]?.durationMillis;
        return <Fragment key={stop.id}>
            {previous && (!matchingIds || matchingIds.has(previous.id)) && <VehicleLeg origin={previous} destination={stop} durationMillis={duration} />}
            <StopCard {...cardActions} stop={stop} number={index + 1} selected={stop.id === selectedId}
                extras={<ScheduleExtras stop={stop} date={day.date} timeZone={timeZone} />} />
        </Fragment>;
    });
}
