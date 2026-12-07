import { inferStopIcon, STOP_ICON_LABELS, type StopIcon } from './stopIcons';

interface CategoryGroup {
    key: StopIcon;
    label: string;
    categories: readonly StopIcon[];
}

export const PLACE_CATEGORIES: readonly CategoryGroup[] = [
    { key: 'sightseeing', label: '관광·체험', categories: ['sightseeing', 'museum', 'park', 'mountain', 'beach', 'activity', 'hotSpring', 'temple', 'arcade'] },
    { key: 'restaurant', label: '식당', categories: ['restaurant'] },
    { key: 'cafe', label: '카페', categories: ['cafe'] },
    { key: 'shopping', label: '쇼핑', categories: ['shopping', 'convenience'] },
    { key: 'hotel', label: '숙소', categories: ['hotel'] },
    { key: 'train', label: '교통', categories: ['train', 'airport', 'subway', 'bus', 'ferry', 'parking', 'car', 'fuel', 'tram'] },
    { key: 'other', label: '기타', categories: ['other', 'rest', 'hospital', 'luggage'] },
];

export const placeCategoryGroup = (category: StopIcon) => PLACE_CATEGORIES.find(group => group.categories.includes(category));
export const placeCategoryLabel = (category: StopIcon) => placeCategoryGroup(category)?.label ?? '기타';

export function categoryMatches(category: StopIcon, filter: readonly string[]): boolean {
    return !filter.length || filter.includes(placeCategoryGroup(category)?.key ?? 'other');
}

export function catalogCategoryFilter(filter: readonly string[]): string | null {
    return filter.flatMap(key => PLACE_CATEGORIES.find(group => group.key === key)?.categories ?? []).join(',') || null;
}


export function stopCategory({ kind, icon }: { kind: string; icon?: StopIcon }): StopIcon {
    const group = PLACE_CATEGORIES.find(item => item.label === kind);
    if (group) return group.key;
    const legacy = (Object.keys(STOP_ICON_LABELS) as StopIcon[]).find(key => STOP_ICON_LABELS[key] === kind);
    return legacy ?? icon ?? inferStopIcon(kind);
}
