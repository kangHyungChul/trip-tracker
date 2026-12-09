import type { Candidate, Stop, Trip } from '../types';
import { distanceKilometers } from './coordinates';
import { placeCategoryLabel, type CatalogCategoryGroup } from './placeCategories';
import { catalogDetailText, catalogMenu } from './catalogDetails';
import { getMemberClient } from './memberAuth';
import { catalogPlaceMarker, type CatalogPlace } from './placeCatalog';

export type TripCatalogReference = { key: string; id?: string; name: string; localName?: string; lat: number | null; lng: number | null };

const validId = (id: string | undefined): id is string => Boolean(id && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id));
const normalized = (value: string) => value.normalize('NFKC').trim().toLowerCase();

export function hasCatalogLink(item: Candidate | Stop) {
    return !item.catalogDetached && Boolean(item.catalogPlaceId ||
        ('title' in item ? item.sourceCandidateId : item.id)?.startsWith('catalog-'));
}

function candidateCatalogId(candidate?: Candidate) {
    if (candidate?.catalogDetached) return undefined;
    const id = candidate?.catalogPlaceId ?? (candidate?.id.startsWith('catalog-') ? candidate.id.slice(8) : undefined);
    return validId(id) ? id : undefined;
}

export function tripCatalogReferences(trip: Pick<Trip, 'days' | 'candidates'>): TripCatalogReference[] {
    const candidates = new Map(trip.candidates?.map(item => [item.id, item]));
    return [
        ...[...candidates.values()].filter(item => !item.catalogDetached).map(item => ({ key: item.id, id: candidateCatalogId(item), name: item.name, localName: item.localQuery, lat: item.lat, lng: item.lng })),
        ...trip.days.flatMap(day => day.stops.filter(stop => !stop.catalogDetached).map(stop => {
            const sourceId = stop.sourceCandidateId;
            const linked = stop.catalogPlaceId ?? candidateCatalogId(candidates.get(sourceId ?? ''))
                ?? (sourceId?.startsWith('catalog-') ? sourceId.slice(8) : undefined);
            return { key: stop.id, id: validId(linked) ? linked : undefined, name: stop.title,
                localName: stop.localQuery, lat: stop.lat, lng: stop.lng };
        })),
    ];
}

export function matchTripCatalogPlaces(references: readonly TripCatalogReference[], places: readonly CatalogPlace[]) {
    const byId = new Map(places.map(place => [place.id, place]));
    const matched = new Map<string, CatalogPlace>();
    for (const reference of references) {
        if (reference.id) {
            const place = byId.get(reference.id);
            if (place) matched.set(reference.key, place);
            continue;
        }
        if (reference.lat === null || reference.lng === null) continue;
        const position = { lat: reference.lat, lng: reference.lng };
        const names = [reference.name, reference.localName].flatMap(name => name?.trim() ? [normalized(name)] : []);
        const nearby = places.filter(place => place.lat !== null && place.lng !== null
            && [place.name, place.local_name].some(name => names.includes(normalized(name)))
            && distanceKilometers(position, { lat: place.lat, lng: place.lng }) <= 0.08);
        if (nearby.length === 1) matched.set(reference.key, nearby[0]);
    }
    return matched;
}

export function tripCatalogLookup(references: readonly TripCatalogReference[]): [string[], string[]] {
    const ids = [...new Set(references.flatMap(ref => ref.id ? [ref.id] : []))].sort();
    const names = [...new Set(references.flatMap(ref => !ref.id
        ? [ref.name, ref.localName].filter((name): name is string => Boolean(name?.trim())) : []))].sort();
    return [ids, names];
}

export async function fetchTripCatalogPlaces([ids, names]: ReturnType<typeof tripCatalogLookup>): Promise<CatalogPlace[]> {
    if (!ids.length && !names.length) return [];
    const client = await getMemberClient();
    const requests = (column: 'id' | 'name' | 'local_name', values: string[]) =>
        Array.from({ length: Math.ceil(values.length / 35) }, async (_, index) => {
            const { data, error } = await client.from('catalog_places').select('*').in(column, values.slice(index * 35, index * 35 + 35))
                .returns<CatalogPlace[]>();
            if (error) throw error;
            return data ?? [];
        });
    const rows = (await Promise.all([...requests('id', ids), ...requests('name', names), ...requests('local_name', names)])).flat();
    return [...new Map(rows.map(place => [place.id, place])).values()];
}

export function catalogCandidateView(candidate: Candidate, place: CatalogPlace, categories?: readonly CatalogCategoryGroup[]): Candidate {
    const marker = catalogPlaceMarker(place, categories);
    return { ...candidate, name: place.name, query: place.address ? place.name + ' ' + place.address : place.name,
        localQuery: place.local_name, category: place.category, lat: candidate.catalogKeepPosition ? candidate.lat : place.lat,
        lng: candidate.catalogKeepPosition ? candidate.lng : place.lng, hours: place.hours, source: place.website,
        kind: place.description, budget: catalogDetailText(place.category_details, 'price') ?? '',
        menu: catalogMenu(place.category_details).filter(item => item.featured === true).map(item => item.name).join(' · '),
        catalogIcon: candidate.catalogIcon ?? marker.category, iconColor: candidate.catalogIconColor ?? marker.color };
}

export function tripStopNote(stop: Stop, candidates: readonly Candidate[] | undefined) {
    if (stop.catalogDetached || stop.catalogPlaceId || !stop.sourceCandidateId?.startsWith('catalog-')) return stop.note;
    const source = candidates?.find(candidate => candidate.id === stop.sourceCandidateId);
    const generated = source && [source.kind, source.menu, source.hours].filter(Boolean).join('\n');
    return stop.note === generated ? '' : stop.note;
}

export function catalogStopView(stop: Stop, place: CatalogPlace, categories?: readonly CatalogCategoryGroup[]): Stop {
    const marker = catalogPlaceMarker(place, categories);
    return { ...stop, title: place.name, query: place.address ? place.name + ' ' + place.address : place.name,
        localQuery: place.local_name, lat: stop.catalogKeepPosition ? stop.lat : place.lat ?? stop.lat,
        lng: stop.catalogKeepPosition ? stop.lng : place.lng ?? stop.lng, source: place.website,
        category: place.category, kind: placeCategoryLabel(place.category, categories),
        icon: stop.catalogIcon ?? marker.category, iconColor: stop.catalogIconColor ?? marker.color };
}
