import { describe, expect, it } from 'vitest';
import { groupByPosition, parseCoordinateFields } from './coordinates';

describe('shared coordinates', () => {
    it('accepts zero and boundary values without interpreting blank fields as zero', () => {
        expect(parseCoordinateFields('0', '180')).toEqual({ lat: 0, lng: 180 });
        expect(parseCoordinateFields('-90', '0')).toEqual({ lat: -90, lng: 0 });
        expect(parseCoordinateFields(' ', '0')).toBeNull();
        expect(parseCoordinateFields('90.01', '0')).toBeNull();
        expect(parseCoordinateFields('0', 'Infinity')).toBeNull();
    });

    it('groups places at the same coordinates in input order and skips missing pins', () => {
        const first = { id: 'first', position: { lat: 41.77, lng: 140.73 } };
        const second = { id: 'second', position: { lat: 41.77, lng: 140.73 } };
        const other = { id: 'other', position: { lat: 41.78, lng: 140.73 } };
        const noPin = { id: 'no-pin', position: null };
        const groups = groupByPosition([first, second, other, noPin], item => item.position);
        expect([...groups.values()]).toEqual([[first, second], [other]]);
    });
});
