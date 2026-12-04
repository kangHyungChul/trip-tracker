import type { CandidateCategory } from '../types';

const food = [['price', '가격대'], ['reservation', '예약 안내'], ['lastOrder', '라스트오더']] as const;
const visit = [['admission', '입장료'], ['lastEntry', '마지막 입장'], ['reservation', '예약 안내'], ['entrance', '입구 안내']] as const;
const transit = [['line', '노선'], ['platform', '터미널·승강장'], ['exit', '출구 안내']] as const;
const fields: Partial<Record<CandidateCategory, readonly (readonly [string, string])[]>> = {
    restaurant: food, cafe: food, sightseeing: visit, museum: visit, park: visit, activity: visit, mountain: visit, beach: visit,
    hotel: [['checkIn', '체크인'], ['checkOut', '체크아웃'], ['luggage', '짐 보관']],
    shopping: [['stores', '주요 매장·품목'], ['taxFree', '면세 안내']],
    airport: transit, subway: transit, train: transit, bus: transit, ferry: transit,
    parking: [['price', '주차 요금'], ['entrance', '차량 입구']],
    luggage: [['price', '보관 요금'], ['conditions', '보관 조건']],
};
export const categoryPlaceFields = (category: CandidateCategory) => fields[category] ?? [];

export interface CatalogMenuItem {
    name: string;
    price: string;
    photo: string;
    featured?: boolean;
}

export type CatalogDetails = Record<string, string | CatalogMenuItem[] | undefined>;
export const MAX_CATALOG_MENU_ITEMS = 10;
export const hasCatalogMenu = (category: CandidateCategory) => category === 'restaurant' || category === 'cafe';

export function catalogDetailText(details: CatalogDetails | undefined, key: string) {
    const value = details?.[key];
    return typeof value === 'string' ? value : undefined;
}

export function catalogMenuPhoto(value: string) {
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password && url.href.length <= 800 ? url.href : '';
    } catch {
        return '';
    }
}

export function catalogMenu(details?: CatalogDetails): CatalogMenuItem[] {
    const legacy = catalogDetailText(details, 'menu')?.trim();
    const items = Array.isArray(details?.menuItems) ? details.menuItems.slice(0, MAX_CATALOG_MENU_ITEMS).filter(
        item => item && typeof item.name === 'string' && !!item.name && typeof item.price === 'string' && typeof item.photo === 'string',
    ) : [];
    if (!legacy || items.some(item => typeof item.featured === 'boolean')) return items;
    return items.map(item => item.name.trim() === legacy ? { ...item, featured: true } : item);
}

export function readCatalogMenuForm(form: FormData): CatalogMenuItem[] {
    const names = form.getAll('menu_name').map(value => String(value).trim());
    const prices = form.getAll('menu_price').map(value => String(value).trim());
    const photos = form.getAll('menu_photo').map(value => String(value).trim());
    const featured = new Set(form.getAll('menu_featured').map(String));
    if (names.length > MAX_CATALOG_MENU_ITEMS) throw new Error('메뉴는 최대 10개까지 등록할 수 있습니다.');
    return names.flatMap((name, index) => {
        const price = prices[index] ?? '';
        const rawPhoto = photos[index] ?? '';
        const representative = featured.has(String(index));
        if (!name && !price && !rawPhoto && !representative) return [];
        if (!name || name.length > 100 || price.length > 60) throw new Error('메뉴 이름과 가격을 확인해 주세요.');
        const photo = rawPhoto ? catalogMenuPhoto(rawPhoto) : '';
        if (rawPhoto && !photo) throw new Error('메뉴 사진에는 HTTPS 이미지 주소를 입력해 주세요.');
        return [{ name, price, photo, ...(representative ? { featured: true } : {}) }];
    });
}

