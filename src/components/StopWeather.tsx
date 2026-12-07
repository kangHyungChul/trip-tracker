import { LoadingSkeleton } from './LoadingSkeleton';
import { ChevronDown, CloudSun } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Day, Stop } from '../types';
import { localDateTime } from '../lib/planning';
import { ExternalLink } from './common';

const variables = ['temperature_2m', 'precipitation_probability', 'snowfall', 'wind_speed_10m', 'visibility'] as const;
type Variable = typeof variables[number];
type Hourly = { time: string[] } & Record<Variable, (number | null)[]>;
const cache = new Map<string, { expires: number; request: Promise<Hourly> }>();

function forecast(lat: number, lng: number, date: string) {
    const latitude = lat.toFixed(3);
    const longitude = lng.toFixed(3);
    const key = [latitude, longitude, date].join('/');
    const cached = cache.get(key);
    if (cached && cached.expires > Date.now()) return cached.request;
    if (cache.size >= 100) cache.delete(cache.keys().next().value!);
    const params = new URLSearchParams({ latitude, longitude, timezone: 'auto', start_date: date, end_date: date, hourly: variables.join(',') });
    const request = fetch(`https://api.open-meteo.com/v1/forecast?${params}`)
        .then(async response => {
            if (!response.ok) throw new Error('날씨를 불러올 수 없습니다.');
            const body = await response.json() as { hourly?: Hourly };
            if (!body.hourly?.time.length) throw new Error('해당 날짜의 예보가 없습니다.');
            return body.hourly;
        }).catch(error => {
            cache.delete(key);
            throw error;
        });
    cache.set(key, { expires: Date.now() + 30 * 60_000, request });
    return request;
}

export function DayWeather({ day, timeZone }: { day: Day; timeZone?: string }) {
    const place = day.stops.find(stop => stop.lat !== 0 || stop.lng !== 0);
    const daysUntil = (Date.parse(day.date) - Date.parse(localDateTime(timeZone, new Date()).date)) / 86_400_000;
    if (!place || !(daysUntil >= 0 && daysUntil < 16)) return null;
    return <DayForecast key={[day.date, place.lat, place.lng].join('/')} date={day.date} place={place} />;
}

function DayForecast({ date, place }: { date: string; place: Stop }) {
    const { lat, lng } = place;
    const [result, setResult] = useState<Hourly>();
    useEffect(() => {
        let active = true;
        void forecast(lat, lng, date).then(data => { if (active) setResult(data); }, () => {});
        return () => { active = false; };
    }, [lat, lng, date]);
    const temperatures = result?.temperature_2m.filter(value => value !== null);
    if (!temperatures?.length) return null;
    const rain = result?.precipitation_probability.filter(value => value !== null);
    return <p className="mt-1 flex items-center gap-1 truncate text-xs text-muted">
        <CloudSun className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{place.title} 기준 · {Math.round(Math.min(...temperatures))}~{Math.round(Math.max(...temperatures))}°C
            {!!rain?.length && ` · 강수 최대 ${Math.max(...rain)}%`}</span>
    </p>;
}

export function StopWeather({ stop, date, timeZone }: { stop: Stop; date: string; timeZone?: string }) {
    const [open, setOpen] = useState(false);
    return <details className="group/weather text-xs" onToggle={event => setOpen(event.currentTarget.open)}>
        <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 rounded-md px-1 text-primary-ink hover:bg-primary-soft [&::-webkit-details-marker]:hidden">
            <CloudSun aria-hidden="true" className="size-3.5" />장소별 날씨
            <ChevronDown aria-hidden="true" className="size-3 group-open/weather:rotate-180" />
        </summary>
        {open && <Forecast key={[stop.lat, stop.lng, stop.start, date, timeZone].join('/')} stop={stop} date={date} timeZone={timeZone} />}
    </details>;
}

function Forecast({ stop, date, timeZone }: { stop: Stop; date: string; timeZone?: string }) {
    const { lat, lng, start } = stop;
    const [result, setResult] = useState<Hourly | string | null>(null);
    const today = localDateTime(timeZone, new Date()).date;
    const daysUntil = (Date.parse(date) - Date.parse(today)) / 86_400_000;
    const status = !date ? '날짜를 지정하면 예보를 볼 수 있습니다.' : daysUntil < 0 ? '지난 일정입니다.'
        : daysUntil >= 16 ? '예보 기간 전입니다. 방문일 15일 전부터 확인할 수 있습니다.'
        : lat === 0 && lng === 0 ? '좌표를 보정하면 예보를 볼 수 있습니다.' : '';
    useEffect(() => {
        if (status) return;
        let active = true;
        void forecast(lat, lng, date).then(
            data => { if (active) setResult(data); },
            () => { if (active) setResult('날씨를 불러올 수 없습니다. 잠시 후 다시 열어 주세요.'); },
        );
        return () => { active = false; };
    }, [lat, lng, date, status]);
    if (status || typeof result === 'string') return <p role="status" className="mt-1 text-muted">{status || (typeof result === 'string' ? result : '')}</p>;
    if (!result) return <LoadingSkeleton label="장소별 예보 불러오는 중" count={1} className="max-w-64" />;
    const hour = start ? start.slice(0, 2) : '12';
    const hourLabel = `${hour}:00`;
    const index = result.time.indexOf(`${date}T${hourLabel}`);
    const measure = (field: Variable, unit: string, scale = 1) => {
        const value = result[field]?.[index];
        return typeof value === 'number' ? `${Number((value / scale).toFixed(1))}${unit}` : '—';
    };
    return <div className="mt-1 text-muted">
        <p>{hourLabel} 현지 예보{!start && ' (시각 미정 · 정오 기준)'}</p>
        <p>기온 {measure('temperature_2m', '°C')} · 강수확률 {measure('precipitation_probability', '%')} · 강설 {measure('snowfall', 'cm')} · 풍속 {measure('wind_speed_10m', 'km/h')} · 가시거리 {measure('visibility', 'km', 1000)}</p>
        <ExternalLink href="https://open-meteo.com/">Open-Meteo</ExternalLink>
    </div>;
}
