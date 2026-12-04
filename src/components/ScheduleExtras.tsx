import { BusFront, CarFront, Footprints } from 'lucide-react';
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
    const label = [route?.service || modeLabels[destination.mode], duration].filter(Boolean).join(' ');
    return <aside aria-label="구간 이동" className="itinerary-leg">
        <span aria-hidden="true" className="itinerary-leg-mode"><ModeIcon className="size-4" /></span>
        <div className="min-w-0 wrap-anywhere">
            <p className="font-semibold text-ink">{label}</p>
            {(route?.line || route?.fare || route?.board || route?.alight || route?.alternative) && <div className="mt-0.5 grid gap-0.5 text-xs">
                {(route.line || route.fare) && <p>{[route.line, route.fare].filter(Boolean).join(', ')}</p>}
                {(route.board || route.alight) && <p>{route.board || '승차 지점 미정'}에서 {route.alight || '하차 지점 미정'}까지</p>}
                {route.alternative && <p>{route.alternative}</p>}
            </div>}
        </div>
        <ExternalLink href={mapsDirections(stopCoordinates(destination), destination.mode, stopCoordinates(origin))} className="btn btn-ghost btn-sm text-primary-ink">구간 길찾기</ExternalLink>
    </aside>;
}

/** 영업 상태 한 줄. compact: 카드용(미확인이면 숨김) / inline: 상세 창의 '영업' 항목 안에 넣을 때 */
export function HoursSummary({ stop, date, compact = false, inline = false }: { stop: Stop; date: string; compact?: boolean; inline?: boolean }) {
    const status = businessStatus(stop.businessHours, date, '', '');
    const warning = /휴무|마감 후|마감 임박|방문 중 마감|개점 전/.test(status);
    if (compact && status.includes('미확인')) return null;
    return <p className={`${inline ? '' : 'text-xs'} ${compact || inline ? '' : 'mt-2'} ${warning ? 'font-semibold text-danger' : 'text-muted'}`}>
        {status}{!compact && stop.businessHours?.checkedAt && ` · ${stop.businessHours.checkedAt} 확인`}
        {!compact && stop.businessHours?.source && <> · <SourceLink url={stop.businessHours.source} label="공식 영업정보" /></>}
    </p>;
}

export function ScheduleExtras({ stop, original, date, timeZone, candidates }: {
    stop: Stop;
    original: Stop;
    date: string;
    timeZone?: string;
    candidates: Candidate[];
}) {
    const selected = candidates.find(place => place.id === original.selectedCandidateId && place.lat !== null && place.lng !== null);
    return <div className="mt-2 space-y-1.5">
        {selected?.hours && <p className="text-xs text-muted">{selected.hours}</p>}
        <HoursSummary stop={stop} date={date} compact />
        <StopWeather stop={stop} date={date} timeZone={timeZone} />
    </div>;
}
