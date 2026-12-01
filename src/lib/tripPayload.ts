import type { Trip } from '../types';

export const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** Keep v3 payloads readable by clients that require the legacy day field. */
export function toTripPayload(trip: Trip) {
    return { ...trip, days: trip.days.map(day => ({ ...day, foods: [] })) };
}
