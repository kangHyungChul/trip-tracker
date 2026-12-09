import { parseTrip } from './trip';
import { inferStopIcon, isStopIcon, type StopIcon } from './stopIcons';
import { DEFAULT_ICON_COLOR, isIconColor } from './iconColors';
import { catalogCategoryFilter, placeCategoryGroup, placeCategoryIcon, stopCategory, type CatalogCategoryGroup } from './placeCategories';
import { googleMapsLink, placeMapsUrl, safeURL } from './links';
import { getMemberClient } from './memberAuth';
import { scheduleCandidate } from './itinerary';
import type { Candidate, CandidateCategory, Trip } from '../types';
import { catalogDetailText, catalogMenu, type CatalogDetails } from './catalogDetails';
import type { CatalogRegionFilter } from './catalogRegions';

export interface CatalogPlace {
    id: string;
    name: string;
    local_name: string;
    aliases: string;
    category: CandidateCategory;
    icon?: StopIcon | null;
    icon_color?: string | null;
    category_details?: CatalogDetails;
    image_paths?: string[];
    region_id?: string | null;
    area_id?: string | null;
    lat: number | null;
    lng: number | null;
    address: string;
    description: string;
    short_description?: string;
    hours: string;
    website: string;
    google_maps_url?: string | null;
    closed_at?: string | null;
}

export const catalogPlaceMapsUrl = (place: Pick<CatalogPlace, 'name' | 'local_name' | 'address' | 'website' | 'google_maps_url' | 'lat' | 'lng'>) =>
    placeMapsUrl({ ...place, localName: place.local_name, url: place.google_maps_url || place.website });
export function catalogPlaceMarker(place: Pick<CatalogPlace, 'category' | 'icon' | 'icon_color'>, categories?: readonly CatalogCategoryGroup[]) {
    return {
        category: isStopIcon(place.icon) ? place.icon : placeCategoryIcon(place.category, categories),
        color: isIconColor(place.icon_color) ? place.icon_color : DEFAULT_ICON_COLOR,
    };
}

export type PlaceDraft = CatalogPlace & { review_note: string; trashed_at?: string | null; merged_into?: string | null };
export const CATALOG_SEARCH_LIMIT = 100;
/** '내 주변 검색' 반경(m) 선택지 */
export const NEARBY_RADII = [100, 300, 500, 1000];
export const radiusLabel = (radius: number) => radius >= 1000 ? radius / 1000 + 'km' : radius + 'm';
export type PlaceResult = { place: CatalogPlace; distance_m: number | null };
export type SearchArea =
    | { south: number; west: number; north: number; east: number }
    | { center_lat: number; center_lng: number; radius_m: number };

export async function findCatalogPlaces(keyword: string, category: readonly string[], area?: SearchArea, region?: CatalogRegionFilter): Promise<PlaceResult[]> {
    const client = await getMemberClient();
    const regionArgs = region?.region ? {
        requested_region: region.region,
        requested_area: region.area === 'other' ? 'other' : region.area ? region.region + ':' + region.area : null,
    } : undefined;
    const { data, error } = await client.rpc(regionArgs ? 'search_catalog_places_filtered' : 'search_catalog_places', {
        keyword, category_filter: catalogCategoryFilter(category), ...area, ...regionArgs,
    });
    if (error) throw error;
    return data ?? [];
}

export function findPlacesByRegion(keyword: string, category: readonly string[], region: CatalogRegionFilter) {
    return findCatalogPlaces(keyword, category, undefined, region);
}

export function createCatalogCandidate(current: Trip, place: CatalogPlace): Candidate {
    const candidateId = 'catalog-' + place.id;
    return {
        ...current.candidates?.find(item => item.id === candidateId),
        id: candidateId, catalogPlaceId: place.id, name: place.name, localQuery: place.local_name,
        region_id: place.region_id, area_id: place.area_id,
        short_description: place.short_description,
        googleMapsUrl: place.google_maps_url || undefined,
        query: place.address ? place.name + ' ' + place.address : place.name,
        category: place.category, lat: place.lat, lng: place.lng, iconColor: catalogPlaceMarker(place).color,
        kind: place.description, hours: place.hours, source: place.website,
        menu: catalogMenu(place.category_details).filter(item => item.featured === true).map(item => item.name).join(' · ')
            || catalogDetailText(place.category_details, 'menu') || '',
        budget: catalogDetailText(place.category_details, 'price') ?? '', parking: '',
    };
}

export function scheduleCatalogPlace(current: Trip, place: CatalogPlace, dayId: string, afterStopId?: string) {
    if (place.closed_at) throw new Error('폐업한 장소는 새 일정에 추가할 수 없습니다.');
    const day = current.days.find(item => item.id === dayId);
    if (!day) throw new Error('날짜를 다시 선택해 주세요.');
    if (place.lat === null || place.lng === null) throw new Error('좌표가 등록된 장소만 일정에 담을 수 있습니다.');
    const candidate = createCatalogCandidate(current, place);
    const trip = { ...current, candidates: [...(current.candidates ?? []).filter(item => item.id !== candidate.id), candidate] };
    const result = scheduleCandidate(trip, {
        candidateId: candidate.id, dayId, afterStopId: afterStopId ?? day.stops.at(-1)?.id ?? '', start: '',
        mode: 'walking', position: { lat: place.lat, lng: place.lng },
    });
    result.stop.icon = candidate.catalogIcon ?? catalogPlaceMarker(place).category;
    return result;
}


export function catalogDraftsFromTrip(payload: unknown, existing: PlaceDraft[]): Omit<PlaceDraft, 'id'>[] {
    const trip = parseTrip(payload);
    const drafts: Omit<PlaceDraft, 'id'>[] = [];
    const seen = new Set(existing.map(draftKey));
    const candidateIds = new Set(trip.candidates?.map(candidate => candidate.id));
    const review_note = '';
    function add(place: Omit<PlaceDraft, 'id'>) {
        const category = placeCategoryGroup(place.category)?.key ?? place.category;
        const key = draftKey(place);
        if (!place.name || seen.has(key)) return;
        seen.add(key);
        drafts.push({ ...place, category, icon: place.icon ?? (category !== place.category ? placeCategoryIcon(place.category) : null) });
    }

    for (const candidate of trip.candidates ?? []) {
        add({
            name: candidate.name.trim().slice(0, 250), local_name: (candidate.localQuery ?? '').slice(0, 250),
            aliases: candidate.query.slice(0, 1000), category: candidate.category,
            icon_color: DEFAULT_ICON_COLOR,
            lat: candidate.lat, lng: candidate.lng, address: '', description: candidate.kind.slice(0, 3000),
            hours: candidate.hours.replace(/^기존 여행 기록(?:[^\S\r\n]*·[^\S\r\n]*|$)/u, '').slice(0, 1000),
            website: safeURL(candidate.source).slice(0, 2000), review_note,
            google_maps_url: googleMapsLink(candidate.googleMapsUrl ?? '') || undefined,
            region_id: candidate.region_id, area_id: candidate.area_id,
            short_description: candidate.short_description,
        });
    }

    for (const stop of trip.days.flatMap(day => day.stops)) {
        if (stop.sourceCandidateId && candidateIds.has(stop.sourceCandidateId)) continue;
        add({
            name: stop.title.trim().slice(0, 250), local_name: (stop.localQuery ?? '').slice(0, 250),
            aliases: stop.query.slice(0, 1000), category: stopCategory(stop), icon: stop.icon ?? inferStopIcon(stop.kind),
            icon_color: DEFAULT_ICON_COLOR,
            lat: stop.lat, lng: stop.lng, address: '', description: '', hours: '',
            website: safeURL(stop.source).slice(0, 2000), review_note,
            region_id: stop.region_id, area_id: stop.area_id,
            short_description: stop.short_description,
        });
    }
    return drafts;
}

function draftKey(place: Pick<CatalogPlace, 'name' | 'category' | 'lat' | 'lng'>) {
    return JSON.stringify([place.name.trim().normalize('NFKC').toLowerCase(), placeCategoryGroup(place.category)?.key ?? place.category, place.lat, place.lng]);
}
