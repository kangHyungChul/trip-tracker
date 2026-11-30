import { ArrowDown } from 'lucide-react';
import { stopPosition } from '../lib/itinerary';
import { businessStatus, modeLabels } from '../lib/planning';
import type { Food, Stop } from '../types';
import { ExternalLink, SourceLink } from './common';
import { StopWeather } from './StopWeather';

export function VehicleLeg({ origin, destination }: { origin: Stop; destination: Stop }) {
    const route = destination.transport;
    const point = (stop: Stop) => { const { lat, lng } = stopPosition(stop); return `${lat},${lng}`; };
    const params = new URLSearchParams({ api: '1', origin: point(origin), destination: point(destination), travelmode: destination.mode });
    return <div className="flex items-start gap-2.5 px-3 py-1.5 text-xs text-muted">
        <span className="grid h-6 w-[30px] shrink-0 place-items-center"><ArrowDown aria-hidden="true" className="size-3.5" /></span>
        <div className="min-w-0 flex-1">
            <div className="flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-medium">{[route?.service || modeLabels[destination.mode], route?.line, route?.duration, route?.fare].filter(Boolean).join(' · ')}</span>
                <ExternalLink href={`https://www.google.com/maps/dir/?${params}`} className="whitespace-nowrap font-medium text-green">구간 길찾기</ExternalLink>
            </div>
            {(route?.board || route?.alight) && <p>{route.board || '승차 지점 미정'} → {route.alight || '하차 지점 미정'}</p>}
            {route?.alternative && <p>{route.alternative}</p>}
        </div>
    </div>;
}

export function HoursSummary({ stop, date, compact = false }: { stop: Stop; date: string; compact?: boolean }) {
    const status = businessStatus(stop.businessHours, date, stop.start, stop.end);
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
    candidates: Food[];
    onChoose: (id: string) => void;
}) {
    const selected = candidates.find(place => place.id === original.selectedCandidateId && place.lat !== null && place.lng !== null);
    return <div className="mt-2 space-y-1.5">
        {!!candidates.length && <div className="flex flex-wrap items-center gap-2 text-xs">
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
