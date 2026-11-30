import { stopDestination, stopPosition } from '../lib/itinerary';
import { gmaps } from '../lib/links';
import { businessStatus, modeLabels } from '../lib/planning';
import type { Food, Stop } from '../types';
import { ExternalLink, SourceLink } from './common';
import { StopWeather } from './StopWeather';

export function VehicleLeg({ origin, destination }: { origin: Stop; destination: Stop }) {
    const route = destination.transport;
    const point = (stop: Stop) => { const { lat, lng } = stopPosition(stop); return `${lat},${lng}`; };
    const params = new URLSearchParams({ api: '1', origin: point(origin), destination: point(destination), travelmode: destination.mode });
    return <div className="mb-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs">
        <p className="font-semibold">{[route?.service || modeLabels[destination.mode], route?.line, route?.duration, route?.fare].filter(Boolean).join(' · ')}</p>
        {(route?.board || route?.alight) && <p>{route.board || '승차 지점 미정'} → {route.alight || '하차 지점 미정'}</p>}
        {route?.alternative && <p className="text-muted">{route.alternative}</p>}
        <ExternalLink href={`https://www.google.com/maps/dir/?${params}`}>이전 장소에서 길찾기</ExternalLink>
    </div>;
}

export function HoursSummary({ stop, date }: { stop: Stop; date: string }) {
    const status = businessStatus(stop.businessHours, date, stop.start, stop.end);
    const warning = /휴무|마감 후|마감 임박|방문 중 마감|개점 전/.test(status);
    return <p className={`mt-2 text-xs ${warning ? 'font-semibold text-danger' : 'text-muted'}`}>
        {status}{stop.businessHours?.checkedAt && ` · ${stop.businessHours.checkedAt} 확인`}
        {stop.businessHours?.source && <> · <SourceLink url={stop.businessHours.source} label="공식 영업정보" /></>}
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
    return <div className="border-t border-line px-3 py-2">
        {!!candidates.length && <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-2">장소 후보
                <select value={selected?.id ?? ''} onChange={event => onChoose(event.target.value)}>
                    <option value="">기본 · {original.title}</option>
                    {candidates.map(place => <option key={place.id} value={place.id} disabled={place.lat === null || place.lng === null}>
                        {place.name}{place.lat === null || place.lng === null ? ' (좌표 필요)' : ''}
                    </option>)}
                </select>
            </label>
            {selected && <ExternalLink href={gmaps(stopDestination(stop))}>선택한 장소 지도</ExternalLink>}
            {selected?.hours && <p className="w-full text-muted">{selected.hours}</p>}
        </div>}
        <HoursSummary stop={stop} date={date} />
        <StopWeather stop={stop} date={date} timeZone={timeZone} />
    </div>;
}
