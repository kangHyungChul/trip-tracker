// 장소 탐색 상세 패널: 장소 정보 + 저장 + '일정에 담기'

import { useState, type FormEvent, type Ref } from 'react';
import { ArrowLeft, Bookmark, MapPin, X } from 'lucide-react';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';
import { CatalogPlaceDetail, PLACE_ACTION } from './CatalogPlaceDetail';
import type { TripTarget } from '../hooks/useTripTarget';
import { distanceKilometers } from '../lib/coordinates';
import { errorMessage } from '../lib/errors';
import { stopPosition } from '../lib/itinerary';
import { catalogPlaceMarker, type CatalogPlace } from '../lib/placeCatalog';
import { placeCategoryLabel } from '../lib/placeCategories';

interface Props {
    place: CatalogPlace;
    target: TripTarget;
    /** 로그인한 경우에만 저장 버튼을 보여 줍니다. */
    saving?: { saved: boolean; busy: boolean; toggle: () => Promise<void> };
}

export function PlaceDetailHeading({ place, onClose, closeRef, compact }: {
    place: CatalogPlace; onClose: () => void; closeRef: Ref<HTMLButtonElement>; compact: boolean;
}) {
    return <header className="flex min-w-0 items-start gap-2.5 border-b border-line px-4 pt-2 pb-3">
        {compact && <button ref={closeRef} type="button" className="icon-btn size-10 shrink-0 border border-line bg-bg text-ink"
            aria-label="장소 목록으로" onClick={onClose}><ArrowLeft className="size-4" aria-hidden="true" /></button>}
        <div className="mt-1"><PlaceCategoryIcon {...catalogPlaceMarker(place)} /></div>
        <div className="min-w-0 flex-1 pt-0.5"><h2 className="line-clamp-2 wrap-anywhere font-semibold leading-snug" title={place.name}>{place.name}</h2>
            <p className="truncate text-xs text-muted">{[placeCategoryLabel(place.category), place.local_name].filter(Boolean).join(" · ")}</p>
            {place.address?.trim() && <p className="mt-1 flex items-start gap-1 text-xs text-muted"><MapPin className="size-3.5 shrink-0" aria-hidden="true" /><span className="wrap-anywhere">{place.address}</span></p>}</div>
        {!compact && <button ref={closeRef} type="button" className="icon-btn shrink-0" aria-label="상세 닫기" onClick={onClose}><X className="size-4" aria-hidden="true" /></button>}
    </header>;
}

export function PlaceDetail({ place, target, saving }: Props) {
    const [message, setMessage] = useState<{ text: string; error?: boolean }>();
    const { trip, trips, days, day, fixedDay } = target;
    const position = place.lat !== null && place.lng !== null ? { lat: place.lat, lng: place.lng } : undefined;
    const stops = day?.stops ?? [];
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
            target.add(place);
            setMessage({ text: place.name + '을(를) 일정에 담았습니다.' });
        } catch (problem) {
            setMessage({ text: errorMessage(problem, '일정에 담지 못했습니다.'), error: true });
        }
    }

    return <div className="grid min-w-0 gap-4 p-4">
            <CatalogPlaceDetail place={place} hideAddress actions={saving && <button type="button" className={PLACE_ACTION} aria-pressed={saving.saved}
                disabled={saving.busy} onClick={() => void toggleSaved()}>
                <Bookmark className={`size-5 ${saving.saved ? 'fill-current text-primary' : ''}`} aria-hidden="true" />{saving.saved ? '저장됨' : '저장'}
            </button>} />
            {days.length > 0 ? <form className="grid min-w-0 gap-2 rounded-xl border border-line bg-bg/50 p-3 sm:grid-cols-2" onSubmit={add}>
                {fixedDay ? <p className="text-sm text-muted sm:col-span-2">{trip?.title} · {fixedDay.title}</p> : <>
                    <label className="grid gap-1 text-sm">여행
                        <select className="place-field min-w-0 max-w-full" value={trip?.id ?? ''} onChange={event => target.selectTrip(event.target.value)}>
                            {trips.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                        </select>
                    </label>
                    <label className="grid gap-1 text-sm">날짜
                        <select className="place-field min-w-0 max-w-full" value={day?.id ?? ''} onChange={event => target.selectDay(event.target.value)}>
                            {days.map((item, index) => <option key={item.id} value={item.id}>{index + 1}일차 {item.date} {item.title}</option>)}
                        </select>
                    </label>
                </>}
                {nearest !== undefined && nearest >= 80 && <p className="rounded-lg bg-bg p-2 text-sm text-muted sm:col-span-2">이 날짜의 일정과 직선거리로 약 {Math.round(nearest)}km 떨어져 있습니다.</p>}
                <button className="btn btn-primary min-h-10 sm:col-span-2" disabled={!position}>일정에 담기</button>
                {!position && <p className="text-sm text-muted sm:col-span-2">좌표 등록 후 일정에 담을 수 있습니다.</p>}
            </form> : <p className="text-sm text-muted">여행 목록에서 날짜를 만든 뒤 일정을 담을 수 있습니다.</p>}
            {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-danger' : 'text-primary-ink'}>{message.text}</p>}
    </div>;
}
