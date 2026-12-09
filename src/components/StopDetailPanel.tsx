// 일정·후보 장소 상세 (네이버·구글 지도 장소 패널 구성). 일정과 후보가 같은 모양·같은 위치로 열립니다.
//  머리: 종류·방문 순서 / 이름 / 시간·영업 상태 / 닫기·이전·다음
//  본문: 사진 줄 → 바로가기 버튼 줄 → 아이콘 정보 목록 → 정보 더보기(등록 장소 소개·메뉴)

import { ChevronLeft, ChevronRight, Clock, FileText, Link2, MapPin, MapPinOff, ParkingSquare, Plus, Timer, UtensilsCrossed, Wallet, X } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import type { Candidate, Stop } from '../types';
import type { CatalogPlace } from '../lib/placeCatalog';
import { stopDestination } from '../lib/itinerary';
import { gmaps, placeMapsUrl } from '../lib/links';
import { STOP_ICON_LABELS } from '../lib/stopIcons';
import { dragScrollRef } from '../lib/dragScroll';
import { placeCategoryLabel } from '../lib/placeCategories';
import { CatalogPlaceDetail, hasEmbeddedCatalogDetails, PlaceShortDescription } from './CatalogPlaceDetail';
import { CatalogImageStrip } from './CatalogImageGallery';
import { SourceLink } from './common';
import { HoursSummary } from './ScheduleExtras';
import { stopIconName } from './StopIcon';
import { StopWeather } from './StopWeather';
import { PlaceErrorReport } from './PlaceReportForm';

const PILL = 'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-line bg-paper px-4 text-sm font-semibold text-ink hover:bg-bg';

interface DetailNav {
    /** 목록 안 순서 (1부터) */
    number: number;
    total: number;
    onBack: () => void;
    onPrev?: () => void;
    onNext?: () => void;
    backRef: Ref<HTMLButtonElement>;
}

/** 상세 머리 공통: 이전·다음 / 닫기 + 종류 줄 + 이름 + 보조 정보 */
function DetailHeading({ label, title, meta, address, shortDescription, number, total, onBack, onPrev, onNext, backRef }: DetailNav & {
    label: string; title: string; meta?: ReactNode; address?: string; shortDescription?: string;
}) {
    return <header className="grid gap-1 border-b border-line px-4 pt-1 pb-4">
        <div className="flex items-center justify-between gap-2">
            {total > 1 ? <div role="group" aria-label="다른 장소 보기" className="inline-flex items-center gap-1 rounded-full border border-line bg-bg p-0.5 text-xs tabular-nums text-muted">
                <button type="button" data-detail-navigation className="icon-btn size-9 rounded-full enabled:bg-paper enabled:text-ink enabled:hover:bg-primary-soft disabled:opacity-35" onClick={onPrev} disabled={!onPrev} aria-label="이전 장소">
                    <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <span aria-label={`${total}곳 중 ${number}번째`} className="min-w-12 text-center"><strong className="font-semibold text-ink">{number}</strong><span className="mx-1 text-faint">/</span>{total}</span>
                <button type="button" data-detail-navigation className="icon-btn size-9 rounded-full enabled:bg-paper enabled:text-ink enabled:hover:bg-primary-soft disabled:opacity-35" onClick={onNext} disabled={!onNext} aria-label="다음 장소">
                    <ChevronRight className="size-4" aria-hidden="true" />
                </button>
            </div> : <span />}
            <button ref={backRef} type="button" className="icon-btn -mr-2 size-10" onClick={onBack} aria-label="상세 닫기" title="닫기">
                <X className="size-5" aria-hidden="true" />
            </button>
        </div>
        <p className="text-sm text-muted">{label}</p>
        <h2 className="wrap-anywhere text-xl font-bold leading-snug">{title}</h2>
        <PlaceShortDescription text={shortDescription} />
        {address?.trim() && <p className="flex items-start gap-1.5 text-sm text-muted">
            <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span className="wrap-anywhere">{address}</span>
        </p>}
        {meta && <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">{meta}</div>}
    </header>;
}

/** 일정 상세 머리: 종류·방문 순서 / 이름 / 시간·영업 상태 */
type DetailPlace = Pick<CatalogPlace, 'address' | 'short_description'>;

export function StopDetailHeading({ stop, date, place, ...nav }: DetailNav & { stop: Stop; date: string; place?: DetailPlace }) {
    const time = [stop.start && (stop.end ? `${stop.start}–${stop.end}` : stop.start), stop.timeNote].filter(Boolean).join(' · ');
    return <DetailHeading {...nav} label={`${STOP_ICON_LABELS[stopIconName(stop)]} · ${nav.number}번째 방문`} title={stop.title} address={place?.address}
        shortDescription={place?.short_description ?? stop.short_description}
        meta={(time || stop.businessHours) && <>
            {time && <span className="font-semibold">{time}</span>}
            {time && stop.businessHours && <span aria-hidden="true" className="text-faint">·</span>}
            {stop.businessHours && <HoursSummary stop={stop} date={date} compact />}
        </>} />;
}

/** 후보 상세 머리: 종류·후보 / 이름 / 일정 포함·위치 상태 */
export function CandidateDetailHeading({ candidate, scheduled, place, ...nav }: DetailNav & { candidate: Candidate; scheduled: boolean; place?: DetailPlace }) {
    const located = candidate.lat !== null && candidate.lng !== null;
    return <DetailHeading {...nav} label={`${placeCategoryLabel(candidate.category)} · 장소 후보`} title={candidate.name} address={place?.address}
        shortDescription={place?.short_description ?? candidate.short_description}
        meta={(scheduled || !located) && <>
            {scheduled && <span className="rounded bg-primary-soft px-1.5 text-xs font-medium text-primary-ink">일정에 있음</span>}
            {!located && <span className="inline-flex items-center gap-1 text-xs text-muted"><MapPinOff className="size-3.5" aria-hidden="true" />위치 미등록</span>}
        </>} />;
}

/** 아이콘 + 내용 한 줄 (네이버 지도 정보 목록 모양) */
function InfoRow({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
    return <li className="flex gap-3 py-2.5">
        <span className="mt-0.5 shrink-0 text-faint" aria-hidden="true">{icon}</span>
        <div className="min-w-0 flex-1 wrap-anywhere"><span className="sr-only">{label}: </span>{children}</div>
    </li>;
}

function DetailActions({ children }: { children: ReactNode }) {
    return <div ref={dragScrollRef} role="group" aria-label="장소 바로가기"
        onDragStart={event => event.preventDefault()}
        className="drag-scroll flex min-w-0 gap-2 overflow-x-auto px-4 [scrollbar-width:none]">{children}</div>;
}

export function StopDetailPanel({ stop, place, linked, loading, date, currency, timeZone, checkedAt, onEdit, canReport }: {
    stop: Stop;
    place?: CatalogPlace;
    linked: boolean;
    loading: boolean;
    date: string;
    currency: string;
    timeZone?: string;
    checkedAt?: string;
    onEdit?: () => void;
    canReport?: boolean;
}) {
    const icon = 'size-5';
    return <div className="grid gap-4 py-4 text-sm">
        <CatalogImageStrip name={stop.title} images={place?.image_paths?.map(path => ({ path })) ?? []} />
        {place?.closed_at && <p className="mx-4 rounded-lg bg-warning-soft px-3 py-2 font-semibold text-warning">폐업한 장소</p>}

        {/* 바로가기: 가로로 넘겨 보는 알약 버튼 줄 */}
        <DetailActions>
            <a href={gmaps(stopDestination(stop), true, stop.mode)} target="_blank" rel="noopener noreferrer"
                className={PILL + ' border-primary bg-primary text-white hover:bg-primary-hover'}>길찾기<span className="sr-only"> (새 창)</span></a>
            <a href={placeMapsUrl({ ...stop, name: place?.name || stop.title, localName: place?.local_name || stop.localQuery,
                address: place?.address, url: place?.google_maps_url || place?.website || stop.source })} target="_blank" rel="noopener noreferrer" className={PILL}>
                <MapPin className="size-4" aria-hidden="true" />구글지도<span className="sr-only"> (새 창)</span></a>
            {stop.parkingQuery && <a href={gmaps(stop.parkingQuery, true)} target="_blank" rel="noopener noreferrer" className={PILL}>
                <ParkingSquare className="size-4" aria-hidden="true" />주차장<span className="sr-only"> 길찾기 (새 창)</span></a>}
            {stop.localQuery && <a href={gmaps(stop.localQuery)} target="_blank" rel="noopener noreferrer" className={PILL}>현지어 검색<span className="sr-only"> (새 창)</span></a>}
            {onEdit && <button type="button" className={PILL} onClick={onEdit}>편집</button>}
        </DetailActions>

        <ul className="divide-y divide-line border-y border-line px-4">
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

        <CatalogMore place={place} loading={loading} linked={linked} currency={currency} />
        {canReport && place && <div className="px-4"><PlaceErrorReport key={place.id} place={place} /></div>}
    </div>;
}

/** 등록 장소의 소개·메뉴 등 (접어 둔 '정보 더보기') */
function CatalogMore({ place, loading, linked, currency }: { place?: CatalogPlace; loading: boolean; linked: boolean; currency: string }) {
    if (place ? !hasEmbeddedCatalogDetails(place) : !loading && !linked) return null;
    return <div className="px-4">
        {place ? <details className="group rounded-xl border border-line">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1 font-semibold [&::-webkit-details-marker]:hidden">
                정보 더보기<ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden="true" />
            </summary>
            <div className="grid gap-4 border-t border-line p-4"><CatalogPlaceDetail place={place} currency={currency} hideImages embedded /></div>
        </details> : loading ? <p role="status" className="text-muted">등록된 장소 정보 불러오는 중…</p>
            : linked && <p className="text-muted">공개 장소를 불러오지 못했습니다. 여행에 저장된 정보를 표시합니다.</p>}
    </div>;
}

/** 후보 상세 본문: 일정 상세와 같은 구성 (사진 → 바로가기 → 정보 목록 → 정보 더보기) */
export function CandidateDetailPanel({ candidate, place, linked, loading, currency, onSchedule, onEdit, canReport }: {
    candidate: Candidate;
    place?: CatalogPlace;
    linked: boolean;
    loading: boolean;
    currency: string;
    onSchedule?: () => void;
    onEdit?: () => void;
    canReport?: boolean;
}) {
    const icon = 'size-5';
    const hours = candidate.hours || place?.hours;
    const destination = candidate.catalogKeepPosition && candidate.lat != null && candidate.lng != null
        ? `${candidate.lat},${candidate.lng}` : candidate.query;
    return <div className="grid gap-4 py-4 text-sm">
        <CatalogImageStrip name={candidate.name} images={place?.image_paths?.map(path => ({ path })) ?? []} />
        {place?.closed_at && <p className="mx-4 rounded-lg bg-warning-soft px-3 py-2 font-semibold text-warning">폐업한 장소</p>}

        <DetailActions>
            <a href={gmaps(destination, true, 'walking')} target="_blank" rel="noopener noreferrer"
                className={onSchedule ? PILL : PILL + ' border-primary bg-primary text-white hover:bg-primary-hover'}>길찾기<span className="sr-only"> (새 창)</span></a>
            <a href={placeMapsUrl({ ...candidate, name: place?.name || candidate.name, localName: place?.local_name || candidate.localQuery,
                address: place?.address, url: place?.google_maps_url || candidate.googleMapsUrl || place?.website || candidate.source })} target="_blank" rel="noopener noreferrer" className={PILL}>
                <MapPin className="size-4" aria-hidden="true" />구글지도<span className="sr-only"> (새 창)</span></a>
            {candidate.localQuery && <a href={gmaps(candidate.localQuery)} target="_blank" rel="noopener noreferrer" className={PILL}>현지어 검색<span className="sr-only"> (새 창)</span></a>}
            {onEdit && <button type="button" className={PILL} onClick={onEdit}>편집</button>}
        </DetailActions>

        <ul className="divide-y divide-line border-y border-line px-4">
            {hours && <InfoRow icon={<Clock className={icon} />} label="영업"><p className="whitespace-pre-line">{hours}</p></InfoRow>}
            {candidate.menu && <InfoRow icon={<UtensilsCrossed className={icon} />} label="메뉴"><span className="mr-1.5 text-muted">메뉴</span>{candidate.menu}</InfoRow>}
            {candidate.budget && <InfoRow icon={<Wallet className={icon} />} label="비용"><span className="mr-1.5 text-muted">비용</span>{candidate.budget}</InfoRow>}
            {candidate.parking && <InfoRow icon={<ParkingSquare className={icon} />} label="주차">{candidate.parking}</InfoRow>}
            {(candidate.kind || candidate.note) && <InfoRow icon={<FileText className={icon} />} label="메모">
                {candidate.kind && <p>{candidate.kind}</p>}
                {candidate.note && <p className="whitespace-pre-wrap">{candidate.note}</p>}
            </InfoRow>}
            {candidate.source && <InfoRow icon={<Link2 className={icon} />} label="출처">
                <SourceLink url={candidate.source} className="font-semibold text-primary-ink hover:underline" />
            </InfoRow>}
        </ul>

        <CatalogMore place={place} loading={loading} linked={linked} currency={currency} />
        {canReport && place && <div className="px-4"><PlaceErrorReport key={place.id} place={place} /></div>}
        {onSchedule && !place?.closed_at && <div className="border-t border-line px-4 pt-3">
            <button type="button" onClick={onSchedule} className="btn btn-primary w-full">
                <Plus className="size-4" aria-hidden="true" />일정에 추가
            </button>
        </div>}
    </div>;
}
