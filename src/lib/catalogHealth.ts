import { distanceKilometers, isLatLng } from './coordinates';
import type { PlaceDraft } from './placeCatalog';
import type { CatalogPublication } from './catalogPublication';

const nameKey = (name: string) => name.normalize('NFKC').trim().toLocaleLowerCase('ko').replace(/\s+/gu, ' ');
const hasPosition = (place: PlaceDraft) => isLatLng(place) && (place.lat !== 0 || place.lng !== 0);

export function catalogHealth(places: readonly PlaceDraft[], publication: ReadonlyMap<string, CatalogPublication>) {
    const names = new Map<string, PlaceDraft[]>();
    const pairs = new Map<string, [PlaceDraft, PlaceDraft]>();
    for (const place of places) {
        for (const key of new Set([place.name, place.local_name].map(nameKey).filter(Boolean))) {
            const group = names.get(key) ?? [];
            for (const existing of group) {
                if (isLatLng(place) && isLatLng(existing) && hasPosition(place) && hasPosition(existing)
                    && distanceKilometers(existing, place) <= 0.08) {
                    pairs.set(existing.id + '/' + place.id, [existing, place]);
                }
            }
            group.push(place);
            names.set(key, group);
        }
    }
    return {
        pending: places.filter(place => publication.get(place.id) === 'pending'),
        missingPosition: places.filter(place => !hasPosition(place)),
        missingAddress: places.filter(place => !place.address.trim()),
        duplicates: [...pairs.values()],
        closed: places.filter(place => place.closed_at),
    };
}
