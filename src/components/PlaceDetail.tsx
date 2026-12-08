// 장소 탐색 상세 패널: 장소 정보 + 저장 + '일정에 담기'

import { useState, type FormEvent, type Ref } from 'react';
import { Bookmark, CalendarPlus, MapPin, X } from 'lucide-react';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';
import { CatalogPlaceDetail, PLACE_ACTION } from './CatalogPlaceDetail';
import type { TripTarget } from '../hooks/useTripTarget';
import { distanceKilometers } from '../lib/coordinates';
import { errorMessage } from '../lib/errors';
import { stopPosition } from '../lib/itinerary';
import { catalogPlaceMarker, type CatalogPlace } from '../lib/placeCatalog';
import { placeCategoryLabel } from '../lib/placeCategories';
import { modeLabels } from '../lib/planning';
import { reportReasons, submitCatalogReport, type CatalogReportReason } from '../lib/catalogWorkspace';

interface Props {
    place: CatalogPlace;
    target: TripTarget;
    /** 로그인한 경우에만 저장 버튼을 보여 줍니다. */
    saving?: { saved: boolean; busy: boolean; toggle: () => Promise<void> };
}

export function PlaceDetailHeading({ place, onClose, closeRef }: {
    place: CatalogPlace; onClose: () => void; closeRef: Ref<HTMLButtonElement>;
}) {
    return <header className="flex min-w-0 items-start gap-2.5 border-b border-line px-4 pt-2 pb-3">
        <div className="mt-1"><PlaceCategoryIcon {...catalogPlaceMarker(place)} /></div>
        <div className="min-w-0 flex-1 pt-0.5"><h2 className="line-clamp-2 wrap-anywhere font-semibold leading-snug" title={place.name}>{place.name}</h2>
            <p className="truncate text-xs text-muted">{[placeCategoryLabel(place.category), place.local_name].filter(Boolean).join(" · ")}</p>
            {place.address?.trim() && <p className="mt-1 flex items-start gap-1 text-xs text-muted"><MapPin className="size-3.5 shrink-0" aria-hidden="true" /><span className="wrap-anywhere">{place.address}</span></p>}</div>
        <button ref={closeRef} type="button" className="icon-btn size-10 shrink-0" aria-label="상세 닫기" title="닫기" onClick={onClose}><X className="size-5" aria-hidden="true" /></button>
    </header>;
}

export function PlaceDetail({ place, target, saving }: Props) {
    const [message, setMessage] = useState<{ text: string; error?: boolean }>();
    const [insertion, setInsertion] = useState<{ dayId: string; afterId: string }>();
    const { trip, trips, days, day, fixedDay } = target;
    const position = place.lat !== null && place.lng !== null ? { lat: place.lat, lng: place.lng } : undefined;
    const stops = day?.stops ?? [];
    const afterId = insertion && insertion.dayId === day?.id ? insertion.afterId || undefined : undefined;
    const anchorIndex = stops.findIndex(stop => stop.id === afterId);
    const anchor = stops[anchorIndex];
    const nextStop = anchor ? stops[anchorIndex + 1] : undefined;
    const visits = stops.filter(stop => !stop.catalogDetached &&
        (stop.catalogPlaceId ? stop.catalogPlaceId === place.id : stop.sourceCandidateId === 'catalog-' + place.id)).length;
    const nearest = position && stops.length ? Math.min(...stops.map(stop => distanceKilometers(position, stopPosition(stop)))) : undefined;

    async function toggleSaved() {
        setMessage(undefined);
        try {
            await saving?.toggle();
        } catch (problem) {
            setMessage({ text: errorMessage(problem, '장소를 저장하지 못했습니다.'), error: true });
        }
    }

    function add(event: FormEvent) {
        event.preventDefault();
        try {
            if (place.closed_at) throw new Error('폐업한 장소는 새 일정에 담을 수 없습니다.');
            target.add(place, afterId);
            setInsertion(undefined);
            setMessage({ text: `${place.name}을(를) ${day?.title ?? '선택한 날짜'} ${anchor ? `‘${anchor.title}’ 뒤` : '맨 끝'}에 담았습니다.` });
        } catch (problem) {
            setInsertion(undefined);
            setMessage({ text: errorMessage(problem, '일정에 담지 못했습니다.'), error: true });
        }
    }

    return <div className="grid min-w-0 gap-4 p-4">
            <CatalogPlaceDetail place={place} hideAddress actions={saving && <button type="button" className={PLACE_ACTION} aria-pressed={saving.saved}
                disabled={saving.busy} onClick={() => void toggleSaved()}>
                <Bookmark className={`size-5 ${saving.saved ? 'fill-current text-primary' : ''}`} aria-hidden="true" />{saving.saved ? '저장됨' : '저장'}
            </button>} />
            {place.closed_at ? <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm font-semibold text-warning">폐업한 장소</p>
            : days.length > 0 ? <form aria-label="일정에 담기" className="grid min-w-0 gap-3 rounded-xl border border-line bg-bg/50 p-3 sm:grid-cols-2" onSubmit={add}>
                <h3 className="flex items-center gap-2 text-sm font-semibold sm:col-span-2"><CalendarPlus className="size-4 text-primary-ink" aria-hidden="true" />일정에 담기</h3>
                {fixedDay ? <p className="text-sm text-muted sm:col-span-2">{trip?.title} · {fixedDay.title}</p> : <>
                    <label className="grid gap-1 text-sm">여행
                        <select className="place-field min-w-0 max-w-full" value={trip?.id ?? ''} onChange={event => {
                            setInsertion(undefined); setMessage(undefined); target.selectTrip(event.target.value);
                        }}>
                            {trips.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                        </select>
                    </label>
                    <label className="grid gap-1 text-sm">날짜
                        <select className="place-field min-w-0 max-w-full" value={day?.id ?? ''} onChange={event => {
                            setInsertion(undefined); setMessage(undefined); target.selectDay(event.target.value);
                        }}>
                            {days.map((item, index) => <option key={item.id} value={item.id}>{index + 1}일차 {item.date} {item.title}</option>)}
                        </select>
                    </label>
                </>}
                {day && stops.length > 0 && <label className="grid min-w-0 gap-1 text-sm sm:col-span-2">추가 위치
                    <select className="place-field min-w-0 max-w-full" value={anchor?.id ?? ''} onChange={event => {
                        setInsertion({ dayId: day.id, afterId: event.target.value });
                        setMessage(undefined);
                    }}>
                        <option value="">일정 맨 끝</option>
                        {stops.map((stop, index) => <option key={stop.id} value={stop.id}>{index + 1}. {stop.title} 뒤</option>)}
                    </select>
                </label>}
                {anchor && <p className="wrap-anywhere text-xs text-muted sm:col-span-2">
                    {anchor.title} → 도보 → <strong className="text-primary-ink">{place.name}</strong>{nextStop && <> → {modeLabels[nextStop.mode]} → {nextStop.title}</>}
                </p>}
                {visits > 0 && <p className="text-xs text-muted sm:col-span-2">이 날짜에 이미 {visits}회 담긴 장소입니다. 다시 추가할 수 있습니다.</p>}
                {nearest !== undefined && nearest >= 80 && <p className="rounded-lg bg-bg p-2 text-sm text-muted sm:col-span-2">이 날짜의 일정과 직선거리로 약 {Math.round(nearest)}km 떨어져 있습니다.</p>}
                <button className="btn btn-primary min-h-11 sm:col-span-2" disabled={!position}>일정에 담기</button>
                {!position && <p className="text-sm text-muted sm:col-span-2">좌표 등록 후 일정에 담을 수 있습니다.</p>}
            </form> : <p className="text-sm text-muted">여행 목록에서 날짜를 만든 뒤 일정을 담을 수 있습니다.</p>}
            {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-danger' : 'text-primary-ink'}>{message.text}</p>}
            {saving && <PlaceReportForm key={place.id} placeId={place.id} />}
    </div>;
}

function PlaceReportForm({ placeId }: { placeId: string }) {
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState<{ text: string; ok: boolean }>();
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const form = event.currentTarget;
        const values = new FormData(form);
        setBusy(true);
        setStatus(undefined);
        try {
            await submitCatalogReport(placeId, values.get('reason') as CatalogReportReason, String(values.get('note') ?? ''));
            form.reset();
            setStatus({ text: '오류 제보를 접수했습니다.', ok: true });
        } catch (problem) {
            setStatus({ text: errorMessage(problem, '제보를 보내지 못했습니다.'), ok: false });
        } finally { setBusy(false); }
    }
    return <details className="rounded-xl border border-line p-3 text-sm">
        <summary className="cursor-pointer font-semibold">장소 정보 오류 제보</summary>
        <form className="mt-3 grid gap-2" onSubmit={event => void submit(event)}>
            <label className="grid gap-1">제보 유형<select name="reason" className="place-field">
                {Object.entries(reportReasons).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
            </select></label>
            <label className="grid gap-1">설명 (선택)<textarea name="note" maxLength={500} rows={3} /></label>
            <button className="btn btn-outline justify-self-start" disabled={busy}>제보 보내기</button>
        </form>
        {status && <p role={status.ok ? 'status' : 'alert'} className={status.ok ? 'mt-2 text-muted' : 'mt-2 text-danger'}>{status.text}</p>}
    </details>;
}
