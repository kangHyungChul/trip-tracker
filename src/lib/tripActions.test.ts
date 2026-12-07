import { expect, it } from 'vitest';
import { blankCandidate, blankDay, blankStop, createTrip } from './trip';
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

it('여행 기간 양 끝을 포함하고 역순과 30일 초과를 거부한다', () => {
    expect(createTrip('여행', undefined, '2026-12-31', '2027-01-02').days.map(day => day.date))
        .toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
    expect(() => createTrip('여행', undefined, '2027-01-03', '2027-01-02')).toThrow();
    expect(() => createTrip('여행', undefined, '2027-01-01', '2027-01-31')).toThrow();
});

it('일정 이동 후 앞뒤 구간의 이전 정보를 지우고, 삭제 취소는 이후 변경을 유지한다', () => {
    let trip = createTrip('여행', undefined, '2027-01-01', '2027-01-02');
    const [source, target] = trip.days;
    const first = { ...blankStop(), id: 'first', title: '첫 장소', query: '첫 장소', lat: 41.77, lng: 140.73 };
    const moved = { ...first, id: 'moved', title: '옮길 장소', note: '메모', transport: { duration: '10분' } };
    const last = { ...first, id: 'last', title: '마지막 장소', transport: { duration: '15분' } };
    source.stops = [first, moved, last];
    const actions = createTripActions({
        getTrip: () => trip,
        commit: next => { trip = next; },
        update: recipe => { trip = recipe(trip); },
    });
    expect(actions.saveStop(source.id, moved, target.id).ok).toBe(true);
    expect(trip.days[0].stops.map(stop => stop.id)).toEqual(['first', 'last']);
    expect(trip.days[0].stops[1].transport).toBeUndefined();
    expect(trip.days[1].stops[0]).toMatchObject({ id: 'moved', note: '메모' });
    expect(trip.days[1].stops[0].transport).toBeUndefined();
    actions.deleteStop(source.id, first.id);
    actions.toggleDone(source.id, last.id, true);
    expect(actions.restoreStop(source.id, first, 0, undefined, last.id).ok).toBe(true);
    expect(trip.days[0].stops.map(stop => [stop.id, stop.done])).toEqual([['first', false], ['last', true]]);
});
