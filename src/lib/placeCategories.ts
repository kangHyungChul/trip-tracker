import type { StopIcon } from './stopIcons';

interface CategoryGroup {
    key: StopIcon;
    label: string;
    categories: readonly StopIcon[];
}

export const PLACE_CATEGORIES: readonly CategoryGroup[] = [
    { key: 'sightseeing', label: '관광·체험', categories: ['sightseeing', 'museum', 'park', 'mountain', 'beach', 'activity'] },
    { key: 'restaurant', label: '식당', categories: ['restaurant'] },
    { key: 'cafe', label: '카페', categories: ['cafe'] },
    { key: 'shopping', label: '쇼핑', categories: ['shopping'] },
    { key: 'hotel', label: '숙소', categories: ['hotel'] },
    { key: 'train', label: '교통', categories: ['train', 'airport', 'subway', 'bus', 'ferry', 'parking', 'car', 'fuel'] },
    { key: 'other', label: '기타', categories: ['other', 'rest', 'hospital', 'luggage'] },
];

export const placeCategoryGroup = (category: StopIcon) => PLACE_CATEGORIES.find(group => group.categories.includes(category));
export const placeCategoryLabel = (category: StopIcon) => placeCategoryGroup(category)?.label ?? '기타';

export function categoryMatches(category: StopIcon, filter: string): boolean {
    return !filter || placeCategoryGroup(category)?.key === filter;
}

export function catalogCategoryFilter(filter: string): string | null {
    if (!filter) return null;
    return PLACE_CATEGORIES.find(group => group.key === filter)?.categories.join(',') ?? filter;
}

