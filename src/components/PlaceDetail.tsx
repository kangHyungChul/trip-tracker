// 장소 탐색 상세 패널: 장소 정보 + 저장 + '일정에 담기'

import { useState, type FormEvent, type Ref } from 'react';
import { Bookmark, CalendarPlus, MapPin, Pencil, X } from 'lucide-react';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';
import { CatalogPlaceDetail, PLACE_ACTION, PlaceShortDescription } from './CatalogPlaceDetail';
import type { TripTarget } from '../hooks/useTripTarget';
import { distanceKilometers } from '../lib/coordinates';
import { errorMessage } from '../lib/errors';
import { stopPosition } from '../lib/itinerary';
import { catalogPlaceMarker, type CatalogPlace } from '../lib/placeCatalog';
import { placeCategoryLabel } from '../lib/placeCategories';
import { modeLabels } from '../lib/planning';
import { PlaceErrorReport } from './PlaceReportForm';

interface Props {
    place: CatalogPlace;
    target: TripTarget;
    canEdit: boolean;
    /** 로그인한 경우에만 저장 버튼을 보여 줍니다. */
    saving?: { saved: boolean; busy: boolean; toggle: () => Promise<void> };
}

export function PlaceDetailHeading({ place, onClose, closeRef }: {
    place: CatalogPlace; onClose: () => void; closeRef: Ref<HTMLButtonElement>;
}) {
    return <header className="flex min-w-0 items-start gap-2.5 border-b border-line px-4 pt-2 pb-3">
        <div className="mt-1"><PlaceCategoryIcon {...catalogPlaceMarker(place)} /></div>
        <div className="grid min-w-0 flex-1 gap-0.5 pt-0.5">
            <h2 className="line-clamp-2 wrap-anywhere font-semibold leading-snug" title={place.name}>{place.name}</h2>
            <p className="truncate text-xs text-muted">{[placeCategoryLabel(place.category), place.local_name].filter(Boolean).join(" · ")}</p>
            <PlaceShortDescription text={place.short_description} />
            {place.address?.trim() && <p className="flex items-start gap-1 text-xs text-muted"><MapPin className="size-3.5 shrink-0" aria-hidden="true" /><span className="wrap-anywhere">{place.address}</span></p>}
        </div>
        <button ref={closeRef} type="button" className="icon-btn size-10 shrink-0" aria-label="상세 닫기" title="닫기" onClick={onClose}><X className="size-5" aria-hidden="true" /></button>
    </header>;
}

export function PlaceDetail({ place, target, canEdit, saving }: Props) {
    const [message, setMessage] = useState<{ text: string; error?: boolean }>();
    const [insertion, setInsertion] = useState<{ dayId: string; afterId: string }>();
    const [insertionOpen, setInsertionOpen] = useState(false);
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
            setInsertionOpen(false);
            setMessage({ text: `${place.name}을(를) ${day?.title ?? '선택한 날짜'} ${anchor ? `‘${anchor.title}’ 뒤` : '맨 끝'}에 담았습니다.` });
        } catch (problem) {
            setInsertion(undefined);
            setMessage({ text: errorMessage(problem, '일정에 담지 못했습니다.'), error: true });
        }
    }

    return <div className="@container grid min-w-0 grid-cols-1 gap-4 p-4">
            <CatalogPlaceDetail place={place} currency={trip?.currency} hideAddress actions={<>
                {saving && <button type="button" className={PLACE_ACTION} aria-pressed={saving.saved}
                    disabled={saving.busy} onClick={() => void toggleSaved()}>
                    <Bookmark className={`size-5 ${saving.saved ? 'fill-current text-primary' : ''}`} aria-hidden="true" />{saving.saved ? '저장됨' : '저장'}
                </button>}
            </>} />
            {place.closed_at ? <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm font-semibold text-warning">폐업한 장소</p>
            : days.length > 0 ? <form aria-label="일정에 담기" className="grid min-w-0 gap-3 rounded-xl border border-line bg-bg/50 p-3 @min-[24rem]:grid-cols-2" onSubmit={add}>
                <h3 className="flex items-center gap-2 text-sm font-semibold col-span-full"><CalendarPlus className="size-4 text-primary-ink" aria-hidden="true" />일정에 담기</h3>
                {fixedDay ? <p className="text-sm text-muted col-span-full">{trip?.title} · {fixedDay.title}</p> : <>
                    <label className="grid min-w-0 gap-1 text-sm">여행
                        <select className="place-field w-full min-w-0 truncate" value={trip?.id ?? ''} onChange={event => {
                            setInsertion(undefined); setInsertionOpen(false); setMessage(undefined); target.selectTrip(event.target.value);
                        }}>
                            {trips.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                        </select>
                    </label>
                    <label className="grid min-w-0 gap-1 text-sm">날짜
                        <select className="place-field w-full min-w-0 truncate" value={day?.id ?? ''} onChange={event => {
                            setInsertion(undefined); setInsertionOpen(false); setMessage(undefined); target.selectDay(event.target.value);
                        }}>
                            {days.map((item, index) => <option key={item.id} value={item.id}>{index + 1}일차 {item.date} {item.title}</option>)}
                        </select>
                    </label>
                </>}
                {day && stops.length > 0 && <div className="grid min-w-0 gap-2 col-span-full">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="text-muted">{anchor ? `‘${anchor.title}’ 뒤` : '일정 맨 끝'}</span>
                        <button type="button" className="btn btn-text btn-sm" aria-expanded={insertionOpen}
                            onClick={() => setInsertionOpen(value => !value)}>추가 위치 변경</button>
                    </div>
                    {insertionOpen && <label className="grid min-w-0 gap-1 text-sm">추가 위치
                        <select className="place-field min-w-0 max-w-full" value={anchor?.id ?? ''} onChange={event => {
                            setInsertion({ dayId: day.id, afterId: event.target.value });
                            setMessage(undefined);
                        }}>
                            <option value="">일정 맨 끝</option>
                            {stops.map((stop, index) => <option key={stop.id} value={stop.id}>{index + 1}. {stop.title} 뒤</option>)}
                        </select>
                    </label>}
                </div>}
                {insertionOpen && anchor && <p className="wrap-anywhere text-xs text-muted col-span-full">
                    {anchor.title} → 도보 → <strong className="text-primary-ink">{place.name}</strong>{nextStop && <> → {modeLabels[nextStop.mode]} → {nextStop.title}</>}
                </p>}
                {visits > 0 && <p className="text-xs text-muted col-span-full">이 날짜에 이미 {visits}회 담긴 장소입니다. 다시 추가할 수 있습니다.</p>}
                {nearest !== undefined && nearest >= 80 && <p className="rounded-lg bg-bg p-2 text-sm text-muted col-span-full">이 날짜의 일정과 직선거리로 약 {Math.round(nearest)}km 떨어져 있습니다.</p>}
                <button className="btn btn-primary min-h-11 col-span-full" disabled={!position}>일정에 담기</button>
                {!position && <p className="text-sm text-muted col-span-full">좌표 등록 후 일정에 담을 수 있습니다.</p>}
            </form> : <p className="text-sm text-muted">여행 목록에서 날짜를 만든 뒤 일정을 담을 수 있습니다.</p>}
            {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-danger' : 'text-primary-ink'}>{message.text}</p>}
            {saving && <PlaceErrorReport key={place.id} place={place} />}
            {canEdit && <a className="btn btn-text btn-sm justify-self-start"
                href={`#/admin?${new URLSearchParams({ edit: JSON.stringify(place.id) })}`} target="_blank" rel="noopener noreferrer">
                <Pencil className="size-3.5" aria-hidden="true" />장소 편집<span className="sr-only"> (새 창)</span>
            </a>}
    </div>;
}
