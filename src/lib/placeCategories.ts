import type { CandidateCategory } from '../types';
import { inferStopIcon, isStopIcon, STOP_ICON_LABELS, type StopIcon } from './stopIcons';

export type CatalogCategoryGroup = {
    key: CandidateCategory;
    label: string;
    defaultIcon: StopIcon;
    categories: readonly CandidateCategory[];
};

export const PLACE_CATEGORIES: readonly CatalogCategoryGroup[] = [
    { key: 'sightseeing', label: '관광·체험', defaultIcon: 'sightseeing', categories: ['sightseeing', 'museum', 'park', 'mountain', 'beach', 'activity', 'hotSpring', 'temple', 'arcade'] },
    { key: 'restaurant', label: '식당', defaultIcon: 'restaurant', categories: ['restaurant'] },
    { key: 'cafe', label: '카페', defaultIcon: 'cafe', categories: ['cafe'] },
    { key: 'shopping', label: '쇼핑', defaultIcon: 'shopping', categories: ['shopping', 'convenience'] },
    { key: 'hotel', label: '숙소', defaultIcon: 'hotel', categories: ['hotel'] },
    { key: 'train', label: '교통', defaultIcon: 'train', categories: ['train', 'airport', 'subway', 'bus', 'ferry', 'parking', 'car', 'fuel', 'tram'] },
    { key: 'other', label: '기타', defaultIcon: 'other', categories: ['other', 'rest', 'hospital', 'luggage'] },
];

let groups = PLACE_CATEGORIES;
const listeners = new Set<() => void>();

export function publishCatalogCategories(next: readonly CatalogCategoryGroup[]) {
    groups = next;
    listeners.forEach(listener => listener());
}

export const getCatalogCategories = () => groups;
export function subscribeCatalogCategories(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

export const isPlaceCategory = (value: unknown): value is CandidateCategory =>
    isStopIcon(value) || (typeof value === 'string' && /^category-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value));

export const placeCategoryGroup = (category: CandidateCategory, catalog = groups) => catalog.find(group => group.categories.includes(category));
export const placeCategoryLabel = (category: CandidateCategory, catalog = groups) =>
    placeCategoryGroup(category, catalog)?.label ?? PLACE_CATEGORIES.find(group => group.categories.includes(category))?.label ?? '기타';

export function placeCategoryIcon(category: CandidateCategory, catalog = groups): StopIcon {
    const group = placeCategoryGroup(category, catalog);
    return group?.key === category ? group.defaultIcon : isStopIcon(category) ? category : 'other';
}

export function categoryMatches(category: CandidateCategory, filter: readonly string[], catalog = groups): boolean {
    return !filter.length || filter.includes(catalog.find(group => group.categories.includes(category))?.key ?? category);
}

export function catalogCategoryFilter(filter: readonly string[]): string | null {
    return filter.flatMap(key => groups.find(group => group.key === key)?.categories ?? (isPlaceCategory(key) ? [key] : [])).join(',') || null;
}

export function stopCategory({ category, kind, icon }: { category?: CandidateCategory; kind: string; icon?: StopIcon }): CandidateCategory {
    if (category) return category;
    const group = groups.find(item => item.label === kind) ?? PLACE_CATEGORIES.find(item => item.label === kind);
    if (group) return group.key;
    const legacy = (Object.keys(STOP_ICON_LABELS) as StopIcon[]).find(key => STOP_ICON_LABELS[key] === kind);
    return legacy ?? icon ?? inferStopIcon(kind);
}
