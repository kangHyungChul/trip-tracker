import { describe, expect, it } from 'vitest';
import { clusterMapPoints } from './mapClusters';

describe('map clustering', () => {
    const places = [
        { id: 'station', point: { lat: 41.775, lng: 140.726 } },
        { id: 'cafe', point: { lat: 41.775, lng: 140.737 } },
        { id: 'airport', point: { lat: 31.8, lng: 130.7 } },
        { id: 'missing', point: null },
    ];

    it('groups nearby pins at overview zoom and counts only positioned items', () => {
        const clusters = clusterMapPoints(places, 8, item => item.point);
        expect(clusters.map(cluster => cluster.items.map(item => item.id))).toEqual([['station', 'cafe'], ['airport']]);
        expect(clusters[0].position.lng).toBeCloseTo(140.7315);
    });

    it('separates nearby places when the map is zoomed in', () => {
        expect(clusterMapPoints(places, 14, item => item.point).map(cluster => cluster.items.length)).toEqual([1, 1, 1]);
    });
});
