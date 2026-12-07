// 일정 장소 상세 (네이버·구글 지도 장소 패널 구성)
//  머리: 종류·방문 순서 / 이름 / 시간·영업 상태 / 닫기·이전·다음
//  본문: 사진 줄 → 바로가기 버튼 줄 → 아이콘 정보 목록 → 정보 더보기(등록 장소 소개·메뉴)

import { ChevronLeft, ChevronRight, Clock, FileText, Link2, MapPin, ParkingSquare, Timer, Wallet, X } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import type { Stop } from '../types';
import type { CatalogPlace } from '../lib/placeCatalog';
import { stopDestination } from '../lib/itinerary';
import { gmaps } from '../lib/links';
import { STOP_ICON_LABELS } from '../lib/stopIcons';
import { CatalogPlaceDetail } from './CatalogPlaceDetail';
import { CatalogImageStrip } from './CatalogImageGallery';
import { SourceLink } from './common';
import { HoursSummary } from './ScheduleExtras';
import { stopIconName } from './StopIcon';
import { StopWeather } from './StopWeather';

const PILL = 'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-line bg-paper px-4 text-sm font-semibold text-ink hover:bg-bg';

/** 상세 머리: 닫기 + 같은 날 이전·다음 장소 이동 + 이름·시간·영업 상태 */
export function StopDetailHeading({ stop, number, total, date, onBack, onPrev, onNext, backRef }: {
    stop: Stop;
    /** 방문 순서 (1부터) */
    number: number;
    total: number;
    date: string;
    onBack: () => void;
    onPrev?: () => void;
    onNext?: () => void;
    backRef: Ref<HTMLButtonElement>;
}) {
    const time = [stop.start && (stop.end ? `${stop.start}–${stop.end}` : stop.start), stop.timeNote].filter(Boolean).join(' · ');
    return <header className="grid gap-1 border-b border-line px-4 pt-1 pb-4">
        <div className="flex items-center justify-between gap-2">
            {total > 1 ? <div role="group" aria-label="다른 장소 보기" className="-ml-2 flex items-center text-sm tabular-nums text-muted">
                <button type="button" className="icon-btn size-9" onClick={onPrev} disabled={!onPrev} aria-label="이전 장소">
                    <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <span aria-label={`${total}곳 중 ${number}번째`}>{number} / {total}</span>
                <button type="button" className="icon-btn size-9" onClick={onNext} disabled={!onNext} aria-label="다음 장소">
                    <ChevronRight className="size-4" aria-hidden="true" />
                </button>
            </div> : <span />}
            <button ref={backRef} type="button" className="icon-btn -mr-2 size-10" onClick={onBack} aria-label="상세 닫기" title="닫기">
                <X className="size-5" aria-hidden="true" />
            </button>
        </div>
        <p className="text-sm text-muted">{STOP_ICON_LABELS[stopIconName(stop)]} · {number}번째 방문</p>
        <h2 className="wrap-anywhere text-xl font-bold leading-snug">{stop.title}</h2>
        {(time || stop.businessHours) && <div className="flex flex-wrap items-center gap-x-2 text-sm">
            {time && <span className="font-semibold">{time}</span>}
            {time && stop.businessHours && <span aria-hidden="true" className="text-faint">·</span>}
            {stop.businessHours && <HoursSummary stop={stop} date={date} compact />}
        </div>}
    </header>;
}

/** 아이콘 + 내용 한 줄 (네이버 지도 정보 목록 모양) */
function InfoRow({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
    return <li className="flex gap-3 py-2.5">
        <span className="mt-0.5 shrink-0 text-faint" aria-hidden="true">{icon}</span>
        <div className="min-w-0 flex-1 wrap-anywhere"><span className="sr-only">{label}: </span>{children}</div>
    </li>;
}

export function StopDetailPanel({ stop, place, linked, loading, date, timeZone, checkedAt, onEdit }: {
    stop: Stop;
    place?: CatalogPlace;
    linked: boolean;
    loading: boolean;
    date: string;
    timeZone?: string;
    checkedAt?: string;
    onEdit?: () => void;
}) {
    const icon = 'size-5';
    return <div className="grid gap-4 py-4 text-sm">
        <CatalogImageStrip name={stop.title} images={place?.image_paths?.map(path => ({ path })) ?? []} />

        {/* 바로가기: 가로로 넘겨 보는 알약 버튼 줄 */}
        <div className="flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
            <a href={gmaps(stopDestination(stop), true, stop.mode)} target="_blank" rel="noopener noreferrer"
                className={PILL + ' border-primary bg-primary text-white hover:bg-primary-hover'}>길찾기<span className="sr-only"> (새 창)</span></a>
            <a href={gmaps(stop.query || stop.title)} target="_blank" rel="noopener noreferrer" className={PILL}>
                <MapPin className="size-4" aria-hidden="true" />구글지도<span className="sr-only"> (새 창)</span></a>
            {stop.parkingQuery && <a href={gmaps(stop.parkingQuery, true)} target="_blank" rel="noopener noreferrer" className={PILL}>
                <ParkingSquare className="size-4" aria-hidden="true" />주차장<span className="sr-only"> 길찾기 (새 창)</span></a>}
            {stop.localQuery && <a href={gmaps(stop.localQuery)} target="_blank" rel="noopener noreferrer" className={PILL}>현지어 검색<span className="sr-only"> (새 창)</span></a>}
            {onEdit && <button type="button" className={PILL} onClick={onEdit}>편집</button>}
        </div>

        <ul className="divide-y divide-line border-y border-line px-4">
            {place?.address && <InfoRow icon={<MapPin className={icon} />} label="주소">{place.address}</InfoRow>}
            {(stop.businessHours || place?.hours) && <InfoRow icon={<Clock className={icon} />} label="영업">
                {stop.businessHours ? <HoursSummary stop={stop} date={date} inline /> : <p className="whitespace-pre-line text-muted">{place?.hours}</p>}
            </InfoRow>}
            {stop.duration && <InfoRow icon={<Timer className={icon} />} label="체류"><span className="mr-1.5 text-muted">체류</span>{stop.duration}</InfoRow>}
            {stop.fee && <InfoRow icon={<Wallet className={icon} />} label="비용"><span className="mr-1.5 text-muted">비용</span>{stop.fee}</InfoRow>}
            {stop.parking && <InfoRow icon={<ParkingSquare className={icon} />} label="주차">{stop.parking}</InfoRow>}
            {stop.note && <InfoRow icon={<FileText className={icon} />} label="메모"><p className="whitespace-pre-wrap">{stop.note}</p></InfoRow>}
            {(stop.source || checkedAt) && <InfoRow icon={<Link2 className={icon} />} label="출처">
                <span className="flex flex-wrap items-center gap-x-2 text-muted">
                    <SourceLink url={stop.source} className="font-semibold text-primary-ink hover:underline" />
                    {checkedAt && <span>{checkedAt.replace(/-/g, '.')} 확인</span>}
                </span>
            </InfoRow>}
        </ul>

        <div className="px-4"><StopWeather stop={stop} date={date} timeZone={timeZone} /></div>

        <div className="px-4">
            {place ? <details className="group rounded-xl border border-line">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1 font-semibold [&::-webkit-details-marker]:hidden">
                    정보 더보기<ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden="true" />
                </summary>
                <div className="grid gap-4 border-t border-line p-4"><CatalogPlaceDetail place={place} hideImages embedded /></div>
            </details> : loading ? <p role="status" className="text-muted">등록된 장소 정보 불러오는 중…</p>
                : linked && <p className="text-muted">공개 장소를 불러오지 못했습니다. 여행에 저장된 정보를 표시합니다.</p>}
        </div>
    </div>;
}
