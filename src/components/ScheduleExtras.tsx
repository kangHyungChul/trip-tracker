import { ArrowDown, BusFront, CarFront, Footprints } from 'lucide-react';
import { mapsDirections } from '../lib/links';
import { stopCoordinates } from '../lib/itinerary';
import { businessStatus, modeLabels } from '../lib/planning';
import type { Candidate, Stop } from '../types';
import { ExternalLink, SourceLink } from './common';
import { StopWeather } from './StopWeather';
import { formatRouteDuration } from '../lib/routes';

export function VehicleLeg({ origin, destination, durationMillis }: { origin: Stop; destination: Stop; durationMillis?: number | null }) {
    const route = destination.transport;
    const ModeIcon = destination.mode === 'walking' ? Footprints : destination.mode === 'transit' ? BusFront : CarFront;
    const duration = route?.duration || (durationMillis != null ? formatRouteDuration(durationMillis) : '');
    return <aside aria-label="구간 이동" className="itinerary-leg grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 rounded-lg border bg-light/70 px-2.5 py-1.5 text-xs text-accent-ink">
        <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-paper text-accent-ink">
            <ModeIcon className="size-4" />
        </span>
        <div className="min-w-0 wrap-anywhere">
            <p className="flex items-center gap-1 text-xs leading-tight text-muted">
                <ArrowDown aria-hidden="true" className="size-3" />구간 이동
            </p>
            <p className="mt-0.5 text-[13px] leading-snug font-bold text-accent-ink">{[route?.service || modeLabels[destination.mode], duration].filter(Boolean).join(' · ')}</p>
        </div>
        <ExternalLink href={mapsDirections(stopCoordinates(destination), destination.mode, stopCoordinates(origin))} className="inline-flex min-h-8 items-center gap-0.5 whitespace-nowrap rounded-lg border border-green/25 bg-paper px-2 text-xs font-semibold text-accent-ink hover:bg-accent-hover max-phone:min-h-11">구간 길찾기</ExternalLink>
        {(route?.line || route?.fare || route?.board || route?.alight || route?.alternative) && <div className="col-start-2 col-end-4 mt-1 grid gap-0.5 wrap-anywhere">
            {(route.line || route.fare) && <p>{[route.line, route.fare].filter(Boolean).join(' · ')}</p>}
            {(route.board || route.alight) && <p>{route.board || '승차 지점 미정'} → {route.alight || '하차 지점 미정'}</p>}
            {route.alternative && <p>{route.alternative}</p>}
        </div>}
    </aside>;
}

export function HoursSummary({ stop, date, compact = false }: { stop: Stop; date: string; compact?: boolean }) {
    const status = businessStatus(stop.businessHours, date, '', '');
    const warning = /휴무|마감 후|마감 임박|방문 중 마감|개점 전/.test(status);
    if (compact && status.includes('미확인')) return null;
    return <p className={`text-xs ${compact ? '' : 'mt-2'} ${warning ? 'font-semibold text-danger' : 'text-muted'}`}>
        {status}{!compact && stop.businessHours?.checkedAt && ` · ${stop.businessHours.checkedAt} 확인`}
        {!compact && stop.businessHours?.source && <> · <SourceLink url={stop.businessHours.source} label="공식 영업정보" /></>}
    </p>;
}

export function ScheduleExtras({ stop, original, date, timeZone, candidates, onChoose }: {
    stop: Stop;
    original: Stop;
    date: string;
    timeZone?: string;
    candidates: Candidate[];
    onChoose?: (id: string) => void;
}) {
    const selected = candidates.find(place => place.id === original.selectedCandidateId && place.lat !== null && place.lng !== null);
    return <div className="mt-2 space-y-1.5">
        {!!candidates.length && onChoose && <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex min-w-0 items-center gap-2"><span className="shrink-0">장소 후보</span>
                <select className="min-w-0 max-w-full flex-1" value={selected?.id ?? ''} onChange={event => onChoose(event.target.value)}>
                    <option value="">기본 · {original.title}</option>
                    {candidates.map(place => <option key={place.id} value={place.id} disabled={place.lat === null || place.lng === null}>
                        {place.name}{place.lat === null || place.lng === null ? ' (좌표 필요)' : ''}
                    </option>)}
                </select>
            </label>
            {selected?.hours && <p className="w-full text-muted">{selected.hours}</p>}
        </div>}
        <HoursSummary stop={stop} date={date} compact />
        <StopWeather stop={stop} date={date} timeZone={timeZone} />
    </div>;
}
