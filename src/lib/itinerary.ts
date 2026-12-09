import { blankStop, clone, newId } from './trip';
import { placeCategoryIcon, placeCategoryLabel } from './placeCategories';
import type { Stop, TravelMode, Trip } from '../types';

export const stopPosition = (stop: { lat: number; lng: number }) => ({ lat: stop.lat, lng: stop.lng });
export function stopCoordinates(stop: Parameters<typeof stopPosition>[0]) {
    const { lat, lng } = stopPosition(stop);
    return `${lat},${lng}`;
}

/** 일정이 만들어진 원본 후보 ID (후보 목록에서 같은 장소를 찾을 때) */
export function currentCandidateId(stop: Pick<Stop, 'sourceCandidateId'>) {
    return stop.sourceCandidateId;
}

export function isScheduledFrom(stops: readonly Stop[], candidateId: string) {
    return stops.some(stop => stop.sourceCandidateId === candidateId);
}

/** 길찾기 목적지: 구글지도 검색어 (장소 카드·지도 정보창이 함께 보여서 좌표보다 알아보기 쉬움) */
export const stopDestination = (stop: Pick<Stop, 'query'> & Partial<Pick<Stop, 'lat' | 'lng' | 'catalogKeepPosition'>>) =>
    stop.catalogKeepPosition && stop.lat != null && stop.lng != null ? stopCoordinates({ lat: stop.lat, lng: stop.lng }) : stop.query;

export interface ScheduleCandidateInput {
    candidateId: string;
    dayId: string;
    afterStopId: string;
    start: string;
    mode: TravelMode;
    position: { lat: number; lng: number };
}

/** 후보는 보존하고 선택한 날짜·기준 장소 바로 뒤에 별도 일정으로 추가합니다. */
export function scheduleCandidate(trip: Trip, input: ScheduleCandidateInput) {
    const next = clone(trip);
    const candidate = next.candidates?.find(item => item.id === input.candidateId);
    const day = next.days.find(item => item.id === input.dayId);
    if (!candidate || !day) throw new Error('후보 또는 날짜가 변경되었습니다. 다시 선택해 주세요.');
    const anchor = input.afterStopId ? day.stops.findIndex(stop => stop.id === input.afterStopId) : -1;
    if (input.afterStopId && anchor < 0) throw new Error('삽입 기준 장소가 삭제되었습니다. 위치를 다시 선택해 주세요.');
    const stop: Stop = {
        ...blankStop(), id: newId(), title: candidate.name, query: candidate.query, localQuery: candidate.localQuery,
        ...input.position, icon: candidate.catalogIcon ?? placeCategoryIcon(candidate.category), iconColor: candidate.catalogIconColor ?? candidate.iconColor, category: candidate.category, kind: placeCategoryLabel(candidate.category),
        start: input.start, duration: '', mode: input.mode, sourceCandidateId: candidate.id, catalogPlaceId: candidate.catalogPlaceId,
        catalogDetached: candidate.catalogDetached,
        catalogKeepPosition: candidate.catalogKeepPosition,
        catalogIcon: candidate.catalogIcon, catalogIconColor: candidate.catalogIconColor,
        region_id: candidate.region_id, area_id: candidate.area_id,
        short_description: candidate.short_description,
        fee: candidate.budget, parking: candidate.parking, businessHours: candidate.businessHours,
        note: candidate.note ?? (!candidate.catalogDetached && (candidate.catalogPlaceId || candidate.id.startsWith('catalog-')) ? '' : [candidate.kind, candidate.menu, candidate.hours].filter(Boolean).join('\n')), source: candidate.source,
    };
    day.stops.splice(anchor + 1, 0, stop);
    // 등록 과정에서 위치를 보완했다면 원본 후보에도 반영합니다.
    candidate.lat = input.position.lat;
    candidate.lng = input.position.lng;
    return { trip: next, stop };
}
