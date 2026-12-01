import type { Trip } from '../types';

/** Keep v3 payloads readable by clients that require the legacy day field. */
export const LOCAL_WRITER_VERSION = 2;

export function toTripPayload(trip: Trip, localWriter = false) {
    return { ...trip, days: trip.days.map(day => ({ ...day, foods: [] })), ...(localWriter ? { writerVersion: LOCAL_WRITER_VERSION } : {}) };
}
