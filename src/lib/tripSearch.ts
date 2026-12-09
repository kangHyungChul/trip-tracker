import type { Candidate, Stop } from '../types';
import { STOP_ICON_LABELS } from './stopIcons';
import { placeCategoryIcon, placeCategoryLabel, stopCategory } from './placeCategories';

/** 대소문자 무시 부분 일치. 검색어가 비어 있으면 항상 일치로 봅니다. */
const includesTerm = (fields: string[], term: string): boolean => {
    const t = term.trim().toLowerCase();
    if (!t) return true;
    return fields.some(field => field.toLowerCase().includes(t));
};

/**
 * 후보 검색: 사람이 읽는 텍스트 필드만 대상으로 합니다.
 * (URL·좌표 문자열까지 걸리지 않도록 JSON 전체 검색은 하지 않음)
 */
export function candidateMatches(candidate: Candidate, term: string): boolean {
    return includesTerm([candidate.name, candidate.query, candidate.localQuery ?? '', candidate.menu, candidate.budget, candidate.kind, candidate.hours, candidate.parking, STOP_ICON_LABELS[placeCategoryIcon(candidate.category)], placeCategoryLabel(candidate.category)], term);
}

/** 장소 검색: 장소의 텍스트 필드만 검색합니다. (후보는 별도 탭에서 검색) */
export function stopMatches(stop: Stop, term: string): boolean {
    const icon = stopCategory(stop);
    return includesTerm([stop.title, stop.query, stop.localQuery ?? '', stop.kind, stop.fee, stop.parking, stop.note,
        STOP_ICON_LABELS[placeCategoryIcon(icon)], placeCategoryLabel(icon)], term);
}
