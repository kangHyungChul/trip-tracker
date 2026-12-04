import { describe, expect, it } from 'vitest';
import { catalogRegionBounds, catalogRegionOf, catalogRegionsFromRows, groupCatalogPlaces, matchesCatalogRegion } from './catalogRegions';
import { createTrip, parseTrip } from './trip';
import { toTripPayload } from './tripPayload';

const station = { lat: 41.774, lng: 140.726 };
const onsen = { lat: 41.779594, lng: 140.785688 };
const railway = { lat: 31.5837, lng: 130.5419 };
const volcano = { lat: 31.5914, lng: 130.6303 };
const unknown = { lat: null, lng: null };

describe('catalog regions', () => {
    it('assigns places to recognizable subareas in each destination', () => {
        expect(catalogRegionOf(station)).toMatchObject({ region: 'hakodate', area: 'station' });
        expect(catalogRegionOf(onsen)).toMatchObject({ region: 'hakodate', area: 'yunokawa' });
        expect(catalogRegionOf(railway)).toMatchObject({ region: 'kagoshima', area: 'city' });
        expect(catalogRegionOf(volcano)).toMatchObject({ region: 'kagoshima', area: 'sakurajima' });
    });
    it('supports city and subarea filters and keeps unlocated places discoverable', () => {
        expect(matchesCatalogRegion(onsen, { region: 'hakodate', area: '' })).toBe(true);
        expect(matchesCatalogRegion(onsen, { region: 'hakodate', area: 'station' })).toBe(false);
        expect(matchesCatalogRegion(unknown, { region: 'other', area: '' })).toBe(true);
        expect(catalogRegionBounds({ region: 'hakodate', area: 'station' })).toMatchObject({ south: 41.768, west: 140.721 });
        expect(groupCatalogPlaces([unknown, volcano, onsen, station]).map(group => group.places[0])).toEqual([station, onsen, volcano, unknown]);
    });
    it('includes Chiran in the southern Ibusuki travel area', () => {
        const chiran = { lat: 31.37838, lng: 130.44478 };
        expect(catalogRegionOf(chiran)).toMatchObject({ region: 'kagoshima', area: 'ibusuki', label: '가고시마 / 이부스키·지란' });
        expect(catalogRegionBounds({ region: 'kagoshima', area: 'ibusuki' })).toMatchObject({ west: 130.39, north: 31.43 });
    });
    it('uses an explicitly assigned region before geographic inference', () => {
        const regions = catalogRegionsFromRows([
            { id: 'osaka', parent_id: null, label: '오사카' },
            { id: 'osaka:namba', parent_id: 'osaka', label: '난바' },
        ]);
        const place = { ...station, region_id: 'osaka', area_id: 'osaka:namba' };
        expect(catalogRegionOf(place, regions)).toMatchObject({ region: 'osaka', area: 'namba', label: '오사카 / 난바' });
        expect(matchesCatalogRegion(place, { region: 'hakodate', area: 'station' }, regions)).toBe(false);
    });
    it('preserves a new travel base across payload serialization and reads old trips', () => {
        const baseRegion = { region: 'osaka', area: 'namba' };
        expect(parseTrip(toTripPayload(createTrip('여행', baseRegion))).baseRegion).toEqual(baseRegion);
        expect(parseTrip(toTripPayload(createTrip('이전 여행'))).baseRegion).toBeUndefined();
    });
});
