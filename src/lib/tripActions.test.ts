import { expect, it } from 'vitest';
import { blankCandidate, blankDay, createTrip } from './trip';
import { createTripActions } from './tripActions';

it('후보를 일정에 추가하고 날짜와 장소 ID를 화면에 반환한다', () => {
    let trip = createTrip('테스트 여행');
    trip.days.push({ ...blankDay(), id: 'day-1' });
    trip.candidates = [{ ...blankCandidate(), id: 'candidate-1', name: '카페', query: '카페' }];
    const actions = createTripActions({
        getTrip: () => trip,
        commit: next => { trip = next; },
        update: recipe => { trip = recipe(trip); },
    });
    const result = actions.addCandidate({
        candidateId: 'candidate-1', dayId: 'day-1', afterStopId: '', start: '10:30',
        mode: 'walking', position: { lat: 41.77, lng: 140.73 },
    });

    const [stop] = trip.days[0].stops;
    expect(result).toEqual({ ok: true, value: { dayId: 'day-1', stopId: stop.id } });
    expect(stop.sourceCandidateId).toBe('candidate-1');
    expect(trip.candidates?.[0].lat).toBe(41.77);
});
