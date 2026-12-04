type Bounds = { south: number; west: number; north: number; east: number };
type LocatedPlace = { lat: number | null; lng: number | null };
type Area = { key: string; label: string; bounds?: Bounds };
export type Region = Area & { areas: Area[] };
type AssignedPlace = LocatedPlace & { region_id?: string | null; area_id?: string | null };

export interface CatalogRegionRow {
    id: string;
    parent_id: string | null;
    label: string;
}

export function catalogRegionsFromRows(rows: readonly CatalogRegionRow[]): Region[] {
    return rows.filter(row => !row.parent_id).map(row => ({
        key: row.id, label: row.label,
        areas: rows.filter(child => child.parent_id === row.id).map(child => ({
            key: child.id.slice(row.id.length + 1), label: child.label,
        })),
    }));
}

function area(key: string, label: string, south: number, west: number, north: number, east: number): Area {
    return { key, label, bounds: { south, west, north, east } };
}

export const CATALOG_REGIONS: readonly Region[] = [
    {
        ...area('hakodate', '하코다테', 41.68, 140.45, 42.15, 141.2),
        areas: [
            area('station', '하코다테역·아침시장', 41.768, 140.721, 41.785, 140.764),
            area('bay', '모토마치·베이', 41.70, 140.65, 41.773, 140.721),
            area('goryokaku', '고료카쿠·혼초', 41.783, 140.718, 41.86, 140.773),
            area('yunokawa', '유노카와·공항', 41.74, 140.773, 41.807, 140.93),
        ],
    },
    {
        ...area('kagoshima', '가고시마', 30.9, 129.9, 32.45, 131.25),
        areas: [
            area('city', '가고시마 시내', 31.43, 130.47, 31.675, 130.586),
            area('sakurajima', '사쿠라지마', 31.53, 130.587, 31.663, 130.76),
            area('ibusuki', '이부스키·지란', 31.12, 130.39, 31.43, 130.7),
            area('airport', '기리시마·공항', 31.73, 130.61, 32.10, 130.94),
        ],
    },
];

export type CatalogRegionFilter = { region: string; area: string };
export const ALL_CATALOG_REGIONS: CatalogRegionFilter = { region: '', area: '' };

function contains({ lat, lng }: LocatedPlace, { south, west, north, east }: Bounds) {
    return lat !== null && lng !== null && lat >= south && lat <= north && lng >= west && lng <= east;
}

export function catalogRegionOf(place: AssignedPlace, regions: readonly Region[] = CATALOG_REGIONS) {
    if (place.region_id) {
        const index = regions.findIndex(item => item.key === place.region_id);
        const region = regions[index];
        const subIndex = region?.areas.findIndex(item => region.key + ':' + item.key === place.area_id) ?? -1;
        const sub = region?.areas[subIndex];
        return { region: place.region_id, area: sub?.key ?? 'other',
            label: (region?.label ?? place.region_id) + ' / ' + (sub?.label ?? '기타 주변 지역'),
            order: (index < 0 ? regions.length : index) * 100 + (subIndex < 0 ? 99 : subIndex) };
    }
    if (place.region_id === null) return { region: 'other', area: '', label: '미분류 지역', order: regions.length * 100 };
    const region = CATALOG_REGIONS.find(item => item.bounds && contains(place, item.bounds));
    if (!region) return { region: 'other', area: '', label: '기타 지역·좌표 미등록', order: CATALOG_REGIONS.length * 100 };
    const index = region.areas.findIndex(item => item.bounds && contains(place, item.bounds));
    const sub = region.areas[index];
    return {
        region: region.key, area: sub?.key ?? 'other',
        label: region.label + ' / ' + (sub?.label ?? '기타 주변 지역'),
        order: CATALOG_REGIONS.indexOf(region) * 100 + (index < 0 ? 99 : index),
    };
}

export function matchesCatalogRegion(place: AssignedPlace, filter: CatalogRegionFilter, regions?: readonly Region[]) {
    if (!filter.region) return true;
    const region = catalogRegionOf(place, regions);
    return region.region === filter.region && (!filter.area || region.area === filter.area);
}

export function catalogRegionBounds(filter: CatalogRegionFilter): Bounds | undefined {
    const region = CATALOG_REGIONS.find(item => item.key === filter.region);
    return region?.areas.find(item => item.key === filter.area)?.bounds ?? region?.bounds;
}

export function groupCatalogPlaces<T extends AssignedPlace>(places: readonly T[], regions?: readonly Region[]) {
    const groups = new Map<string, { key: string; label: string; order: number; places: T[] }>();
    for (const place of places) {
        const { region, area, order, label } = catalogRegionOf(place, regions);
        const key = region + ':' + area;
        const group = groups.get(key);
        if (group) group.places.push(place);
        else groups.set(key, { key, label, order, places: [place] });
    }
    return [...groups.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, 'ko'));
}
