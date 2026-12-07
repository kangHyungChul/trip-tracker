import { dayCost } from '../lib/tripCost';
import { formatMoney } from '../lib/currency';
import type { Trip } from '../types';
import { Modal, ModalHead } from './Modal';

export function TripOverviewDialog({ trip, onClose, onDay }: { trip: Trip; onClose: () => void; onDay: (id: string) => void }) {
    const hasCosts = trip.days.some(day => day.stops.some(stop => stop.amount || stop.extraAmount));
    const total = trip.days.reduce((sum, day) => sum + dayCost(day, trip.travelers), 0);
    return <Modal open onClose={onClose} labelledBy="trip-overview-heading">
        <ModalHead id="trip-overview-heading" title="여행 전체 보기" subtitle={trip.title} onClose={onClose} />
        <div className="grid gap-3 p-5">
            <p className="rounded-lg bg-primary-soft p-3 font-semibold">예상 총비용 {hasCosts ? formatMoney(total, trip.currency) : '입력된 비용 없음'}</p>
            <p className="text-xs text-muted">여행 인원 {trip.travelers}명 기준 · 입력된 비용만 합산</p>
            {trip.days.length ? <ol className="divide-y divide-line">
                {trip.days.map(day => <li key={day.id} className="grid gap-1 py-3">
                    <button type="button" className="justify-self-start text-left font-semibold text-primary-ink hover:underline" onClick={() => onDay(day.id)}>
                        {day.title}{day.date && ` · ${day.date}`}
                    </button>
                    <p className="wrap-anywhere text-sm text-muted">{day.stops.map(stop => stop.title).join(' → ') || '아직 장소가 없습니다.'}</p>
                </li>)}
            </ol> : <p className="text-sm text-muted">아직 추가한 날짜가 없습니다.</p>}
        </div>
    </Modal>;
}
