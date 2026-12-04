import { parseTrip, validateTrip } from './trip';
import { inferStopIcon, isStopIcon } from './stopIcons';
import { DEFAULT_ICON_COLOR, isIconColor } from './iconColors';
import { catalogCategoryFilter, placeCategoryGroup, stopCategory } from './placeCategories';
import { safeURL } from './links';
import { getMemberClient } from './memberAuth';
import { scheduleCandidate } from './itinerary';
import { markDirty } from './sync';
import { readTrip, writeTrip } from './tripStore';
import type { CandidateCategory, Trip } from '../types';
import { catalogDetailText, catalogMenu, type CatalogDetails } from './catalogDetails';
import { catalogRegionOf, type CatalogRegionFilter } from './catalogRegions';

export interface CatalogPlace {
    id: string;
    name: string;
    local_name: string;
    aliases: string;
    category: CandidateCategory;
    icon?: CandidateCategory | null;
    icon_color?: string | null;
    category_details?: CatalogDetails;
    region_id?: string | null;
    area_id?: string | null;
    lat: number | null;
    lng: number | null;
    address: string;
    description: string;
    hours: string;
    website: string;
}
export function catalogPlaceMarker(place: Pick<CatalogPlace, 'category' | 'icon' | 'icon_color'>) {
    return {
        category: isStopIcon(place.icon) ? place.icon : place.category,
        color: isIconColor(place.icon_color) ? place.icon_color : DEFAULT_ICON_COLOR,
    };
}

export type PlaceDraft = CatalogPlace & { review_note: string };
export type PlaceResult = { place: CatalogPlace; distance_m: number | null };
export type SearchArea =
    | { south: number; west: number; north: number; east: number }
    | { center_lat: number; center_lng: number; radius_m: number };

export async function findCatalogPlaces(keyword: string, category: string, area?: SearchArea, region?: CatalogRegionFilter): Promise<PlaceResult[]> {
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

export async function findPlacesByRegion(keyword: string, category: string, region: CatalogRegionFilter): Promise<PlaceResult[]> {
    if (!region.region) return findCatalogPlaces(keyword, category);
    const client = await getMemberClient();
    const { data, error } = await client.rpc('search_catalog_places_in_region', {
        keyword, category_filter: catalogCategoryFilter(category), requested_region: region.region,
        requested_area: region.area === 'other' ? 'other' : region.area ? region.region + ':' + region.area : null,
    });
    if (error) throw error;
    return data ?? [];
}

export function addCatalogPlaceToTrip(place: CatalogPlace, tripId: string, dayId: string) {
    const stored = readTrip(tripId);
    if (stored.status !== 'ok') throw new Error('여행을 불러오지 못했습니다.');
    const result = scheduleCatalogPlace(stored.trip, place, dayId);
    const next = validateTrip({ ...result.trip, updatedAt: new Date().toISOString() });
    if (!writeTrip(next, stored.currentWriter)) throw new Error('기기에 일정을 저장하지 못했습니다.');
    markDirty(tripId);
}

export function scheduleCatalogPlace(current: Trip, place: CatalogPlace, dayId: string) {
    const day = current.days.find(item => item.id === dayId);
    if (!day) throw new Error('날짜를 다시 선택해 주세요.');
    if (place.lat === null || place.lng === null) throw new Error('좌표가 등록된 장소만 일정에 담을 수 있습니다.');
    const marker = catalogPlaceMarker(place);
    const candidateId = 'catalog-' + place.id;
    const trip = {
        ...current,
        candidates: [
            ...(current.candidates ?? []).filter(item => item.id !== candidateId),
            {
                id: candidateId, name: place.name, localQuery: place.local_name,
                query: place.address ? place.name + ' ' + place.address : place.name,
                category: place.category, lat: place.lat, lng: place.lng, iconColor: marker.color,
                kind: place.description, hours: place.hours, source: place.website,
                menu: catalogMenu(place.category_details).filter(item => item.featured === true).map(item => item.name).join(' · ')
                    || catalogDetailText(place.category_details, 'menu') || '', budget: catalogDetailText(place.category_details, 'price') ?? '', parking: '',
            },
        ],
    };
    const result = scheduleCandidate(trip, {
        candidateId, dayId, afterStopId: day.stops.at(-1)?.id ?? '', start: '',
        mode: 'walking', position: { lat: place.lat, lng: place.lng },
    });
    result.stop.icon = marker.category;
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
        const region = catalogRegionOf(place);
        drafts.push({ ...place, category, icon: place.icon ?? (category !== place.category ? place.category : null),
            region_id: region.region === 'other' ? null : region.region,
            area_id: region.area && region.area !== 'other' ? region.region + ':' + region.area : null });
    }

    for (const candidate of trip.candidates ?? []) {
        add({
            name: candidate.name.trim().slice(0, 250), local_name: (candidate.localQuery ?? '').slice(0, 250),
            aliases: candidate.query.slice(0, 1000), category: candidate.category,
            icon_color: DEFAULT_ICON_COLOR,
            lat: candidate.lat, lng: candidate.lng, address: '', description: candidate.kind.slice(0, 3000),
            hours: candidate.hours.replace(/^기존 여행 기록(?:[^\S\r\n]*·[^\S\r\n]*|$)/u, '').slice(0, 1000),
            website: safeURL(candidate.source).slice(0, 2000), review_note,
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
        });
    }
    return drafts;
}

function draftKey(place: Pick<CatalogPlace, 'name' | 'category' | 'lat' | 'lng'>) {
    return JSON.stringify([place.name.trim().normalize('NFKC').toLowerCase(), placeCategoryGroup(place.category)?.key ?? place.category, place.lat, place.lng]);
}
