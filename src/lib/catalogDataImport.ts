import { catalogDraftsFromTrip, type PlaceDraft } from './placeCatalog';
import { isRecord } from './record';
import { isLatLng } from './coordinates';
import { isStopIcon } from './stopIcons';
import { isPlaceCategory } from './placeCategories';
import { isIconColor } from './iconColors';
import { isCatalogMenuPhotoPath, type CatalogMenuItem } from './catalogDetails';
import { googleMapsLink } from './links';
import { CATALOG_REGIONS, catalogRegionOf, type Region } from './catalogRegions';

export const CATALOG_BACKUP_FORMAT = 'trip-tracker-catalog';
export const catalogImportFields = [
    { label: '장소명', keys: ['name'] },
    { label: '현지어 이름', keys: ['local_name'] },
    { label: '검색 별칭', keys: ['aliases'] },
    { label: '카테고리', keys: ['category'] },
    { label: '좌표', keys: ['lat', 'lng'] },
    { label: '주소', keys: ['address'] },
    { label: '소개', keys: ['description'] },
    { label: '한 줄 설명', keys: ['short_description'] },
    { label: '영업시간', keys: ['hours'] },
    { label: '공식 링크', keys: ['website'] },
    { label: 'Google 지도 링크', keys: ['google_maps_url'] },
    { label: '관리자 메모', keys: ['review_note'] },
    { label: '아이콘', keys: ['icon', 'icon_color'] },
    { label: '카테고리 상세', keys: ['category_details'] },
    { label: '지역', keys: ['region_id', 'area_id'] },
    { label: '이미지 경로', keys: ['image_paths'] },
] as const;

export type CatalogImportField = typeof catalogImportFields[number];
export interface CatalogImportEntry {
    place: Partial<PlaceDraft> & Pick<PlaceDraft, 'name' | 'category'>;
    matches: readonly PlaceDraft[];
    regionNote?: string;
}

const normalized = (value: string) => value.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu, ' ');
const textFields = ['local_name', 'aliases', 'address', 'description', 'short_description', 'hours', 'website', 'review_note'] as const;

function readBackupPlace(value: unknown, row: number): CatalogImportEntry['place'] {
    const fail = () => new Error(`장소 백업 ${row + 1}번째 항목의 형식을 확인해 주세요.`);
    if (!isRecord(value) || typeof value.name !== 'string' || !value.name.trim() || !isPlaceCategory(value.category)) throw fail();
    const place: CatalogImportEntry['place'] = { name: value.name.trim(), category: value.category };
    if (value.id !== undefined) {
        if (typeof value.id !== 'string' || !value.id.trim()) throw fail();
        place.id = value.id;
    }
    for (const key of textFields) {
        if (!(key in value)) continue;
        if (typeof value[key] !== 'string') throw fail();
        if (key === 'short_description' && (value[key].length > 100 || /[\r\n]/.test(value[key]))) throw fail();
        place[key] = value[key];
    }
    if ('google_maps_url' in value) {
        const link = value.google_maps_url;
        if (link !== null && (typeof link !== 'string' || link.length > 2000 || !googleMapsLink(link))) throw fail();
        place.google_maps_url = link;
    }
    if ('lat' in value || 'lng' in value) {
        if (isLatLng(value)) {
            place.lat = value.lat;
            place.lng = value.lng;
        } else if (value.lat === null && value.lng === null) {
            place.lat = null;
            place.lng = null;
        } else throw fail();
    }
    if ('icon' in value) {
        if (value.icon !== null && !isStopIcon(value.icon)) throw fail();
        place.icon = value.icon;
    }
    if ('icon_color' in value) {
        if (value.icon_color !== null && !isIconColor(value.icon_color)) throw fail();
        place.icon_color = value.icon_color;
    }
    for (const key of ['region_id', 'area_id'] as const) {
        if (!(key in value)) continue;
        if (value[key] !== null && typeof value[key] !== 'string') throw fail();
        place[key] = value[key];
    }
    if ('image_paths' in value) {
        if (!Array.isArray(value.image_paths) || value.image_paths.length > 5 || !value.image_paths.every(path => typeof path === 'string')) throw fail();
        place.image_paths = value.image_paths;
    }
    if ('category_details' in value) {
        if (!isRecord(value.category_details)) throw fail();
        place.category_details = {};
        for (const [key, detail] of Object.entries(value.category_details)) {
            if (typeof detail === 'string') place.category_details[key] = detail;
            else if (Array.isArray(detail) && detail.every(item => isRecord(item) && typeof item.name === 'string'
                && typeof item.price === 'string' && typeof item.photo === 'string'
                && (item.photoPath === undefined || isCatalogMenuPhotoPath(item.photoPath))
                && (item.featured === undefined || typeof item.featured === 'boolean'))) place.category_details[key] = detail as CatalogMenuItem[];
            else throw fail();
        }
    }
    return place;
}

export function planCatalogImport(payload: unknown, existing: readonly PlaceDraft[], regions: readonly Region[] = CATALOG_REGIONS): CatalogImportEntry[] {
    const isBackup = isRecord(payload) && payload.format === CATALOG_BACKUP_FORMAT;
    if (isBackup && (payload.version !== 1 || !Array.isArray(payload.places))) throw new Error('지원하는 장소 백업 버전인지 확인해 주세요.');
    const places: CatalogImportEntry['place'][] = isBackup
        ? (payload.places as unknown[]).map((record, index) => {
            if (!isRecord(record)) throw new Error(`장소 백업 ${index + 1}번째 항목을 확인해 주세요.`);
            return readBackupPlace(record.draft, index);
        })
        : catalogDraftsFromTrip(payload, []).map(({ name, category, local_name, aliases, lat, lng, description, short_description, hours, website, google_maps_url, region_id, area_id }) =>
            ({ name, category, local_name, aliases, lat, lng, description, short_description, hours, website, google_maps_url, region_id, area_id }));
    const byId = new Map(existing.map(place => [place.id, place]));
    return places.map(place => {
        const byExactId = place.id && byId.get(place.id);
        if (byExactId) return { place, matches: [byExactId] };
        const names = [place.name, place.local_name ?? ''].map(normalized).filter(Boolean);
        const matches = existing.filter(draft => [draft.name, draft.local_name].some(name => names.includes(normalized(name))));
        if (isBackup) return { place, matches };
        return resolveTravelRegion(place, matches, regions);
    });
}

function resolveTravelRegion(place: CatalogImportEntry['place'], matches: readonly PlaceDraft[], regions: readonly Region[]): CatalogImportEntry {
    if (place.region_id === null) return { place: { ...place, area_id: null }, matches };
    if (place.region_id === undefined && matches.length) return { place, matches };
    const inferred = place.region_id === undefined ? catalogRegionOf({ lat: place.lat ?? null, lng: place.lng ?? null }) : undefined;
    const regionId = place.region_id ?? inferred?.region;
    const areaId = inferred ? inferred.area : place.area_id?.slice((regionId?.length ?? 0) + 1);
    const region = regions.find(item => item.key === regionId);
    const area = region?.areas.find(item => item.key === areaId);
    if (place.region_id && (!region || (place.area_id && !area))) {
        const regionNote = '파일에 지정된 지역이 현재 지역 목록에 없습니다.';
        return { place: matches.length ? { ...place, region_id: undefined, area_id: undefined } :
            { ...place, region_id: region?.key ?? null, area_id: null }, matches, regionNote };
    }
    return { place: { ...place, region_id: region?.key ?? null, area_id: region && area ? region.key + ':' + area.key : null }, matches,
        regionNote: inferred && region ? '좌표로 추정한 지역입니다.' : undefined };
}

export function catalogImportChanges(place: CatalogImportEntry['place'], current?: PlaceDraft) {
    return catalogImportFields.filter(field => field.keys.some(key => place[key] !== undefined
        && JSON.stringify(place[key]) !== JSON.stringify(current?.[key])));
}

export function catalogImportHasValue(place: CatalogImportEntry['place'], field: CatalogImportField) {
    return field.keys.some(key => {
        const value = place[key];
        return value != null && (typeof value !== 'string' || !!value.trim())
            && (typeof value !== 'object' || Object.keys(value).length > 0);
    });
}

export function catalogImportValues(place: Partial<PlaceDraft>, fields: readonly CatalogImportField[]) {
    return Object.fromEntries(fields.flatMap(field => field.keys.flatMap(key =>
        place[key] === undefined ? [] : [[key, place[key]]])));
}

export function formatCatalogFieldValue(value: unknown) {
    if (value == null || value === '') return '—';
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
}
