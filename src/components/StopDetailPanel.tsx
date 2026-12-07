import { ArrowLeft, X } from 'lucide-react';
import type { Ref } from 'react';
import type { Stop } from '../types';
import type { CatalogPlace } from '../lib/placeCatalog';
import { stopDestination } from '../lib/itinerary';
import { gmaps } from '../lib/links';
import { CatalogPlaceDetail } from './CatalogPlaceDetail';
import { CatalogImageGallery } from './CatalogImageGallery';
import { ExternalLink, Fact, SourceLink } from './common';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';
import { HoursSummary } from './ScheduleExtras';
import { stopIconName } from './StopIcon';
import { StopWeather } from './StopWeather';

export function StopDetailHeading({ stop, onBack, backRef, compact }: {
    stop: Stop; onBack: () => void; backRef: Ref<HTMLButtonElement>; compact?: boolean;
}) {
    if (compact) return <header className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2">
        <PlaceCategoryIcon category={stopIconName(stop)} color={stop.iconColor} />
        <h2 title={stop.title} className="min-w-0 flex-1 truncate font-semibold">{stop.title}</h2>
        <button ref={backRef} type="button" className="icon-btn size-9 shrink-0" onClick={onBack} aria-label="상세 닫기">
            <X className="size-4" aria-hidden="true" />
        </button>
    </header>;
    return <header className="grid gap-2 border-b border-line px-4 pb-3">
        <button ref={backRef} type="button" className="btn btn-ghost min-h-10 justify-self-start px-0 text-primary-ink" onClick={onBack}>
            <ArrowLeft className="size-4" aria-hidden="true" />일정 목록
        </button>
        <div className="flex min-w-0 items-center gap-2">
            <PlaceCategoryIcon category={stopIconName(stop)} color={stop.iconColor} />
            <h2 className="min-w-0 wrap-anywhere text-lg font-semibold">{stop.title}</h2>
        </div>
    </header>;
}

export function StopDetailPanel({ stop, place, linked, loading, date, timeZone, checkedAt, onEdit, compact }: {
    stop: Stop;
    place?: CatalogPlace;
    linked: boolean;
    loading: boolean;
    date: string;
    timeZone?: string;
    checkedAt?: string;
    onEdit?: () => void;
    compact?: boolean;
}) {
    const extras = <>
        {(stop.fee || stop.parking) && <div className="grid gap-2">
            {stop.fee && <Fact label="비용">{stop.fee}</Fact>}
            {stop.parking && <Fact label="주차">{stop.parking}</Fact>}
        </div>}
        <StopWeather stop={stop} date={date} timeZone={timeZone} />
        {place ? <details className="border-t border-line pt-3">
            <summary className="cursor-pointer font-semibold">장소 상세 정보</summary>
            <div className="mt-3 grid gap-4"><CatalogPlaceDetail place={place} hideImages /></div>
        </details> : loading ? <p role="status" className="text-muted">등록된 장소 정보 불러오는 중…</p>
            : linked && <p className="text-muted">공개 장소를 불러오지 못했습니다. 여행에 저장된 정보를 표시합니다.</p>}
        {(stop.localQuery || stop.parkingQuery || stop.source || checkedAt) && <div className="flex flex-wrap items-center gap-2 text-xs">
            {stop.localQuery && <ExternalLink href={gmaps(stop.localQuery)} className="navlink">현지어 검색</ExternalLink>}
            {stop.parkingQuery && <ExternalLink href={gmaps(stop.parkingQuery, true)} className="navlink">주차장 길찾기</ExternalLink>}
            <SourceLink url={stop.source} />
            {checkedAt && <span className="text-muted">{checkedAt.replace(/-/g, '.')} 확인</span>}
        </div>}
    </>;
    return <div className={`grid gap-3 py-3 text-sm ${compact ? 'px-3' : 'px-4'}`}>
        <CatalogImageGallery name={stop.title} images={place?.image_paths?.map(path => ({ path })) ?? []} />
        {stop.businessHours ? <HoursSummary stop={stop} date={date} inline />
            : place?.hours && <p className="line-clamp-2 text-muted">{place.hours}</p>}
        {stop.note && !compact && <p className="whitespace-pre-wrap wrap-anywhere">{stop.note}</p>}
        <div className="flex flex-wrap gap-2">
            <ExternalLink href={gmaps(stopDestination(stop), true, stop.mode)} className="btn btn-primary">길찾기</ExternalLink>
            {onEdit && <button type="button" className="btn btn-outline" onClick={onEdit}>편집</button>}
        </div>
        {compact ? <details className="border-t border-line pt-2">
            <summary className="cursor-pointer font-semibold">상세 더 보기</summary>
            <div className="mt-3 grid gap-3">
                {stop.note && <p className="whitespace-pre-wrap wrap-anywhere">{stop.note}</p>}
                {extras}
            </div>
        </details> : extras}
    </div>;
}
