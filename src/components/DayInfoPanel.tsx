import { useState } from 'react';
import { useToast } from '../hooks/useToast';
import { ArrowUpRight } from 'lucide-react';
import type { Day, Trip } from '../types';
import { formatMoney } from '../lib/currency';
import { dayCost } from '../lib/tripCost';

export function DayInfoPanel({ day, trip, onTravelersChange, onEditInfo }: {
    day: Day;
    trip: Trip;
    onTravelersChange?: (travelers: number) => void;
    onEditInfo?: () => void;
}) {
    const toast = useToast();
    const [draft, setDraft] = useState<{ value: string; base: number } | null>(null);
    const invalidDraft = draft?.base === trip.travelers ? draft.value : null;
    const changeTravelers = (value: string) => {
        const travelers = Number(value);
        if (Number.isInteger(travelers) && travelers >= 1 && travelers <= 20) {
            setDraft(null);
            if (travelers !== trip.travelers) onTravelersChange?.(travelers);
        } else {
            setDraft({ value, base: trip.travelers });
        }
    };
    const blurTravelers = () => {
        if (invalidDraft !== null) toast('인원은 1~20명입니다.');
        setDraft(null);
    };
    const checkedLabel = trip.checkedAt?.replace(/-/g, '.');
    const hasCosts = day.stops.some(stop => stop.amount !== 0 || stop.extraAmount !== 0);
    return (
        <>
            {(day.subtitle || day.hotel) && <p className="mt-3 hidden text-sm text-muted max-phone:block">{[day.subtitle, day.hotel].filter(Boolean).join(' · ')}</p>}
            <div className="mt-5 rounded-xl bg-bg p-4">
                <div className="min-w-0">
                    <small className="text-[12px] text-muted">{trip.travelers}명 예상 비용</small>
                    {/* formatMoney: 여행 통화의 기호·자릿수로 표시 (예: ₩19,500 / ¥1,950 / $19.5) */}
                    <strong className={`mt-1 block font-semibold ${hasCosts ? 'text-[25px] tracking-[-0.8px]' : 'text-base text-muted'}`}>{hasCosts ? formatMoney(dayCost(day, trip.travelers), trip.currency) : '입력된 비용 없음'}</strong>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted">
                        식비·숙박·렌트·유류·쇼핑 등 입력하지 않은 비용 제외{day.costNote ? ` / ${day.costNote}` : ''}
                    </p>
                </div>
            </div>

            {(day.pace || day.warning) && (
                <div
                    className={`mt-[15px] rounded-[10px] border px-[17px] py-[15px] text-[11px] max-tab:mt-2.5 ${
                        day.tight ? 'border-danger/25 bg-danger/5 text-danger' : 'border-line bg-bg text-muted'
                    }`}
                >
                    {[day.pace, day.warning].filter(Boolean).join(' · ')}
                </div>
            )}

            <div className="my-3.5 flex items-center justify-between text-[11px] max-tab:my-2.5 max-phone:gap-2">
                <label>
                    여행 인원
                    <input
                        type="number"
                        readOnly={!onTravelersChange}
                        min={1}
                        max={20}
                        value={invalidDraft ?? String(trip.travelers)}
                        onChange={event => changeTravelers(event.target.value)}
                        onBlur={blurTravelers}
                        className="mx-[3px] w-[45px] px-[5px] py-[3px]"
                    />
                    명
                </label>
                {onEditInfo && <button type="button" className="btn btn-text" onClick={onEditInfo}>
                    여행 메모 편집<ArrowUpRight className="icon" />
                </button>}
            </div>

            <details className="border-t border-line pt-3 text-[11px] text-muted">
                <summary className="cursor-pointer text-ink">일정·비용 안내 / 출처</summary>
                {trip.notes && <p className="my-3 whitespace-pre-wrap">{trip.notes}</p>}
                <p className="my-3">
                    {checkedLabel ? `${checkedLabel} 확인. ` : ''}식당 예산과 이동·체류시간은 계획용 추정입니다. 휴무·입장료·주차는 현장 공지가 우선합니다.
                    각 장소의 ‘자세히’에서 원문을 확인할 수 있습니다.
                </p>
                <p className="my-3">지도는 Google 지도입니다. 장소 좌표는 구글지도 URL 기준이며, 진입로는 구글지도 길찾기로 확인하세요.</p>
            </details>
        </>
    );

}
