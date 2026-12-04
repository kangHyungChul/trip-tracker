import type { LatLng } from '../lib/coordinates';
import { isLatLng } from '../lib/coordinates';
import { errorMessage } from '../lib/errors';
import { useEffect, useRef, useState } from 'react';
import { resolveLocationWithFallback, type FoundPlace } from '../lib/placeLookup';
import type { Trip } from '../types';
import { ExternalLink } from './common';
import { Modal, ModalFooter, ModalHead } from './Modal';
import { gmaps } from '../lib/links';

interface Target {
    key: string;
    type: 'stop' | 'arrival' | 'candidate';
    label: string;
    query: string;
    localQuery?: string;
    lat: number | null;
    lng: number | null;
    bias?: LatLng;
}

export function coordinateTargets(trip: Trip, linkedPlaces?: ReadonlyMap<string, unknown>): Target[] {
    const stops = trip.days.flatMap(day => day.stops.flatMap(stop => {
        if (linkedPlaces?.has(stop.id) || stop.catalogPlaceId || stop.sourceCandidateId?.startsWith('catalog-') || stop.selectedCandidateId?.startsWith('catalog-')) return [];
        const target: Target = {
            key: `stop:${stop.id}`, type: 'stop', label: `${day.date || day.title} · ${stop.title}`,
            query: stop.query, localQuery: stop.localQuery, lat: stop.lat, lng: stop.lng,
            bias: stop.lat || stop.lng ? { lat: stop.lat, lng: stop.lng } : undefined,
        };
        if (!stop.arrival) return [target];
        const { type, name, lat, lng } = stop.arrival;
        return [target, { key: `arrival:${stop.id}`, type: 'arrival' as const, label: `${target.label} · ${type === 'parking' ? '주차장' : '출입구'}`,
            query: (type === 'parking' ? stop.parkingQuery : '') || name, lat, lng, bias: target.bias }];
    }));
    return [...stops, ...(trip.candidates ?? []).filter(place => !linkedPlaces?.has(place.id) && !place.catalogPlaceId && !place.id.startsWith('catalog-')).map(place => ({
        key: `candidate:${place.id}`, type: 'candidate' as const, label: `후보 · ${place.name}`,
        query: place.query, localQuery: place.localQuery, lat: place.lat, lng: place.lng,
        bias: place.lat === null || place.lng === null ? undefined : { lat: place.lat, lng: place.lng },
    }))];
}

export function applyCoordinateChanges(trip: Trip, changes: { target: Target; point: LatLng }[]) {
    const latest = new Map(coordinateTargets(trip).map(target => [target.key, target]));
    const accepted = new Map(changes.flatMap(({ target, point }) => {
        const current = latest.get(target.key);
        return current && current.query === target.query && current.localQuery === target.localQuery && current.lat === target.lat && current.lng === target.lng ? [[target.key, point] as const] : [];
    }));
    return {
        applied: accepted.size,
        trip: {
            ...trip,
            days: trip.days.map(day => ({ ...day, stops: day.stops.map(stop => ({
                ...stop, ...accepted.get(`stop:${stop.id}`),
                arrival: stop.arrival && { ...stop.arrival, ...accepted.get(`arrival:${stop.id}`) },
            })) })),
            candidates: trip.candidates?.map(place => ({ ...place, ...accepted.get(`candidate:${place.id}`) })),
        },
    };
}

type Result = FoundPlace | string;
const display = (lat: number | null, lng: number | null) => lat === null || lng === null ? '좌표 없음' : `${lat}, ${lng}`;

async function lookup(input: string, fallback?: string, bias?: LatLng): Promise<FoundPlace> {
    const direct = input.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    const place = direct ? { lat: Number(direct[1]), lng: Number(direct[2]), name: '직접 입력', address: '' } : await resolveLocationWithFallback(input, fallback, bias);
    if (!place) throw new Error('장소를 찾지 못했습니다. 이름, 지도 URL 또는 좌표를 다시 입력하세요.');
    if (!isLatLng(place)) throw new Error('좌표 범위를 확인하세요.');
    return place;
}

export function CoordinateCorrection({ trip, linkedPlaces, onClose, onApply }: {
    trip: Trip; linkedPlaces?: ReadonlyMap<string, unknown>; onClose: () => void;
    onApply: (changes: { target: Target; point: LatLng }[]) => void;
}) {
    const [targets] = useState(() => coordinateTargets(trip, linkedPlaces));
    const [inputs, setInputs] = useState<Record<string, string>>({});
    const [results, setResults] = useState<Record<string, Result>>({});
    const [chosen, setChosen] = useState<Set<string>>(() => new Set());
    const [busy, setBusy] = useState(false);
    const [includeCandidates, setIncludeCandidates] = useState(false);
    const running = useRef(0);
    useEffect(() => () => { running.current += 1; }, []);
    const visible = targets.filter(target => target.type !== 'candidate' || includeCandidates);
    const available = visible.flatMap(target => {
        const result = results[target.key];
        return result && typeof result !== 'string' && (target.lat !== result.lat || target.lng !== result.lng)
            ? [{ target, point: { lat: result.lat, lng: result.lng } }] : [];
    });

    const changes = available.filter(({ target }) => chosen.has(target.key));

    const search = async (items: Target[]) => {
        const run = ++running.current;
        setBusy(true);
        const requests = new Map<string, Promise<FoundPlace>>();
        for (const target of items) {
            if (running.current !== run) return;
            const input = (inputs[target.key] ?? target.query).trim();
            const fallback = input === target.query ? target.localQuery : undefined;
            const key = JSON.stringify([input, fallback, target.bias]);
            try {
                if (!input) throw new Error('장소 이름, 지도 URL 또는 위도, 경도를 입력하세요.');
                const request = requests.get(key) ?? lookup(input, fallback, target.bias);
                requests.set(key, request);
                const result = await request;
                if (running.current === run) setResults(previous => ({ ...previous, [target.key]: result }));
            } catch (error) {
                if (running.current === run) setResults(previous => ({ ...previous, [target.key]: errorMessage(error, '검색 실패') }));
            }
        }
        if (running.current === run) setBusy(false);
    };

    return <Modal open onClose={onClose} labelledBy="coordinate-heading">
        <ModalHead id="coordinate-heading" title="전체 동선 좌표 보정" onClose={onClose} />
        <div className="space-y-3 p-5">
            <p className="text-sm text-muted">모든 날짜의 장소와 도착 지점을 조회합니다. 검색 결과를 비교하고 저장할 행에 체크하세요.</p>
            <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeCandidates} disabled={busy} onChange={event => setIncludeCandidates(event.target.checked)} />장소 후보도 포함</label>
                <button type="button" className="btn btn-outline" disabled={busy || !visible.length} onClick={() => void search(visible)}>{busy ? '좌표 조회 중…' : '전체 좌표 조회'}</button>
                {!!available.length && <button type="button" className="btn btn-outline" disabled={busy} onClick={() => {
                    setChosen(changes.length === available.length ? new Set() : new Set(available.map(({ target }) => target.key)));
                }}>{changes.length === available.length ? '선택 해제' : '변경 좌표 전체 선택'}</button>}
                {busy && <button type="button" className="btn btn-outline" onClick={() => { running.current += 1; setBusy(false); }}>조회 중지</button>}
            </div>
            {!visible.length && <p className="text-sm text-muted">보정할 장소가 없습니다.</p>}
            {visible.map(target => {
                const result = results[target.key];
                const found = result && typeof result !== 'string' ? result : undefined;
                const changed = found && (found.lat !== target.lat || found.lng !== target.lng);
                return <div key={target.key} className="rounded-xl border border-line p-3 text-sm">
                    <label className="flex items-center gap-2 font-semibold"><input type="checkbox" disabled={!changed || busy} checked={!!changed && chosen.has(target.key)} onChange={event => {
                        const checked = event.target.checked;
                        setChosen(previous => { const next = new Set(previous); if (checked) next.add(target.key); else next.delete(target.key); return next; });
                    }} />{target.label}</label>
                    <div className="my-2 flex gap-2">
                        <input className="min-w-0 flex-1" aria-label={`${target.label} 검색어 또는 좌표`} value={inputs[target.key] ?? target.query} disabled={busy}
                            onChange={event => {
                                const value = event.target.value;
                                setInputs(previous => ({ ...previous, [target.key]: value }));
                                setResults(previous => { const next = { ...previous }; delete next[target.key]; return next; });
                                setChosen(previous => { const next = new Set(previous); next.delete(target.key); return next; });
                            }} />
                        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => void search([target])}>조회</button>
                    </div>
                    {target.localQuery && <p className="text-muted">현지어 검색어 {target.localQuery}</p>}
                    <p className="text-muted">기존 {display(target.lat, target.lng)}</p>
                    {typeof result === 'string' && <p className="text-danger">{result}</p>}
                    {found && <p><ExternalLink href={gmaps(display(found.lat, found.lng))}>{display(found.lat, found.lng)}</ExternalLink> · {changed ? [found.name, found.address].filter(Boolean).join(' · ') : '변경 없음'}</p>}
                </div>;
            })}
        </div>
        <ModalFooter>
            <button type="button" className="btn btn-outline" onClick={onClose}>닫기</button>
            <button type="button" className="btn btn-primary" disabled={busy || !changes.length} onClick={() => onApply(changes)}>{changes.length}개 좌표 저장</button>
        </ModalFooter>
    </Modal>;
}
