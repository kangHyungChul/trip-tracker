import type { CatalogPlace } from './placeCatalog';

export type CatalogPublication = 'draft' | 'published' | 'pending';
export const publicationLabels = { draft: '비공개 초안', published: '공개 중', pending: '공개 대기' };

function normalizedDetails(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(normalizedDetails);
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
            .map(([key, entry]) => [key, normalizedDetails(entry)]));
    }
    return value;
}

function publicContent(place: CatalogPlace) {
    return [
        place.name, place.local_name, place.aliases, place.category, place.lat, place.lng,
        place.address, place.description, place.short_description ?? '', place.hours, place.website, place.icon ?? null,
        place.icon_color?.toLowerCase() ?? null, normalizedDetails(place.category_details ?? {}),
        place.region_id ?? null, place.area_id ?? null, place.image_paths ?? [], place.google_maps_url ?? null,
    ];
}

export function catalogPublication(draft: CatalogPlace, published?: CatalogPlace): CatalogPublication {
    if (!published) return 'draft';
    const liveContent = JSON.stringify(publicContent(published));
    return JSON.stringify(publicContent(draft)) === liveContent ? 'published' : 'pending';
}
