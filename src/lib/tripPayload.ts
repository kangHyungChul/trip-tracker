import type { Trip } from '../types';

/** Keep v3 payloads readable by clients that require the legacy day field. */
export function toTripPayload(trip: Trip) {
    return { ...trip, days: trip.days.map(day => ({ ...day, foods: [] })) };
}
