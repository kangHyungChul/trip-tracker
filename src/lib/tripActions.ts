import type { Candidate, Day, Stop, Trip } from '../types';
import { errorMessage } from './errors';
import { scheduleCandidate, type ScheduleCandidateInput } from './itinerary';
import { clone, newId, validateTrip } from './trip';

interface TripWriter {
    getTrip: () => Trip;
    commit: (trip: Trip) => void;
    update: (recipe: (trip: Trip) => Trip) => void;
}

export type TripActionResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function createTripActions({ getTrip, commit, update }: TripWriter) {
    const changeDay = (dayId: string, recipe: (day: Day) => Day) =>
        update(trip => ({ ...trip, days: trip.days.map(day => day.id === dayId ? recipe(day) : day) }));

    const perform = <T>(operation: () => T): TripActionResult<T> => {
        try {
            return { ok: true, value: operation() };
        } catch (error) {
            return { ok: false, error: errorMessage(error) };
        }
    };
    const commitValidated = (trip: Trip) => commit(validateTrip(trip));

    return {
        save: (trip: Trip) => perform(() => { commitValidated(trip); return true; }),
        saveStop: (dayId: string, input: Omit<Stop, 'id'> & { id?: string }, targetDayId = dayId) => perform(() => {
            const next = clone(getTrip());
            const source = next.days.find(day => day.id === dayId);
            const target = next.days.find(day => day.id === targetDayId);
            if (!source || !target) throw new Error('날짜가 변경되었습니다. 다시 선택해 주세요.');
            const stop: Stop = { ...input, id: input.id ?? newId() };
            const index = source.stops.findIndex(item => item.id === stop.id);
            if (input.id && index < 0) throw new Error('일정을 찾을 수 없습니다.');
            if (source !== target) {
                if (index >= 0) {
                    source.stops.splice(index, 1);
                    if (source.stops[index]) source.stops[index].transport = undefined;
                }
                stop.transport = undefined;
                target.stops.push(stop);
            } else if (index >= 0) target.stops[index] = stop;
            else target.stops.push(stop);
            commitValidated(next);
            return stop;
        }),
        saveCandidate: (input: Omit<Candidate, 'id'> & { id?: string }) => perform(() => {
            const next = clone(getTrip());
            const candidate: Candidate = { ...input, id: input.id ?? newId() };
            const candidates = next.candidates ??= [];
            const index = candidates.findIndex(item => item.id === candidate.id);
            if (index >= 0) candidates[index] = candidate;
            else candidates.push(candidate);
            commitValidated(next);
            return candidate;
        }),
        addCandidate: (input: ScheduleCandidateInput) => perform(() => {
            const result = scheduleCandidate(getTrip(), input);
            commitValidated(result.trip);
            return { dayId: input.dayId, stopId: result.stop.id };
        }),
        saveDay: (dayId: string | null | undefined, fields: Omit<Day, 'id' | 'stops'>) => perform(() => {
            const next = clone(getTrip());
            const id = dayId ?? newId();
            if (dayId) next.days = next.days.map(day => day.id === id ? { ...day, ...fields } : day);
            else next.days.push({ ...fields, id, stops: [] });
            commitValidated(next);
            return id;
        }),
        deleteDay: (dayId: string) => {
            const trip = getTrip();
            const index = trip.days.findIndex(day => day.id === dayId);
            const days = trip.days.filter(day => day.id !== dayId);
            update(current => ({ ...current, days }));
            return days[Math.max(0, index - 1)]?.id ?? '';
        },
        deleteStop: (dayId: string, stopId: string) =>
            changeDay(dayId, day => ({ ...day, stops: day.stops.filter(stop => stop.id !== stopId) })),
        restoreStop: (dayId: string, stop: Stop, index: number, predecessor?: string, successor?: string) => perform(() => {
            const next = clone(getTrip());
            const day = next.days.find(item => item.id === dayId);
            if (!day || next.days.some(item => item.stops.some(current => current.id === stop.id))) {
                throw new Error('날짜 또는 일정이 변경되어 실행을 취소할 수 없습니다.');
            }
            const after = day.stops.findIndex(item => item.id === predecessor);
            const before = day.stops.findIndex(item => item.id === successor);
            day.stops.splice(before >= 0 ? before : after >= 0 ? after + 1 : index, 0, stop);
            commitValidated(next);
            return true;
        }),
        deleteCandidate: (id: string) =>
            update(trip => ({ ...trip, candidates: trip.candidates?.filter(candidate => candidate.id !== id) ?? [] })),
        reorderStops: (dayId: string, stops: Stop[]) => changeDay(dayId, day => ({ ...day, stops })),
        toggleDone: (dayId: string, stopId: string, done: boolean) =>
            changeDay(dayId, day => ({ ...day, stops: day.stops.map(stop => stop.id === stopId ? { ...stop, done } : stop) })),
        setTravelers: (travelers: number) => {
            if (Number.isInteger(travelers) && travelers >= 1 && travelers <= 20) update(trip => ({ ...trip, travelers }));
        },
    };
}
