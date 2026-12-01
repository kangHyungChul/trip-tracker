import { LEGACY_TRIP_ID } from './tripLegacy';
import { parseTrip } from './trip';

export const SAMPLE_TRIP_ID = LEGACY_TRIP_ID;

export async function loadSampleTrip() {
    const { default: seed } = await import('../data/seed.json');
    return parseTrip(seed);
}
