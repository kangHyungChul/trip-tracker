import { distanceKilometers, isLatLng, type LatLng } from './coordinates';
import { findCatalogPlaces, type CatalogPlace } from './placeCatalog';
import { readMapsLink, searchGooglePlaces, type FoundPlace } from './placeLookup';
import { googleMapsLink } from './links';

const normalize = (text: string) => text.normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g, ' ');

function exactCatalogPlaceName(place: CatalogPlace, keyword: string) {
    return [place.name, place.local_name, ...place.aliases.split(/[,;|\n]/)].some(name => normalize(name) === normalize(keyword));
}

export async function findRegistrationPlaces(input: string, fallback: string | undefined, bias?: LatLng | null) {
    const link = /^https?:\/\//i.test(input) ? await readMapsLink(input) : null;
    const googleMapsUrl = link ? googleMapsLink(input) || undefined : undefined;
    if (link && isLatLng(link)) {
        return { kind: 'match' as const, place: { lat: link.lat, lng: link.lng, name: link.name, address: '', googleMapsUrl }, fromLink: true };
    }
    const keyword = link ? link.name : input;
    if (!keyword) throw new Error('장소 이름이나 좌표가 들어 있는 구글지도 링크를 입력해 주세요.');
    const keywords = [...new Set([keyword, fallback?.trim()].filter((value): value is string => Boolean(value)))];
    const catalogRows = await Promise.all(keywords.map(value => findCatalogPlaces(value, []).catch(() => [])));
    const places = Array.from(new Map(catalogRows.flat().flatMap(({ place }) => isLatLng(place)
        && (place.lat !== 0 || place.lng !== 0) ? [[place.id, place] as const] : [])).values());
    const exact = places.filter(place => keywords.some(value => exactCatalogPlaceName(place, value)));
    const options = exact.length ? exact : places;
    const matches = options.flatMap(place => isLatLng(place) ? [{ lat: place.lat, lng: place.lng, name: place.name,
        address: place.address, localName: place.local_name, googleMapsUrl: googleMapsUrl ?? place.google_maps_url ?? undefined }] : []);
    if (exact.length === 1 && places.length === 1) return { kind: 'match' as const, place: matches[0], fromLink: false };
    if (bias) matches.sort((a, b) => distanceKilometers(a, bias) - distanceKilometers(b, bias));
    if (matches.length) return { kind: 'choices' as const, places: matches, keyword, fallback, googleMapsUrl };
    return { kind: 'google' as const, keyword, fallback, googleMapsUrl };
}

export async function findGoogleRegistrationPlaces(keyword: string, fallback?: string, bias?: LatLng | null): Promise<FoundPlace[]> {
    const matches = await searchGooglePlaces(keyword, bias);
    if (matches.length || !fallback || normalize(keyword) === normalize(fallback)) return matches;
    return searchGooglePlaces(fallback, bias);
}
