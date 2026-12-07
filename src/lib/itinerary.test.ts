import { describe, expect, it } from 'vitest';
import { createTrip, parseTrip, validateTrip } from './trip';
import { scheduleCandidate, stopDestination, stopPosition } from './itinerary';
import { STOP_ICON_LABELS } from './stopIcons';
import seed from '../test/fixtures/sample-trip.json';

const fresh = () => parseTrip(seed);
const input = (trip = fresh()) => ({ candidateId: trip.candidates![0].id, dayId: trip.days[0].id, afterStopId: '', start: '12:00', mode: 'walking' as const, position: { lat: 31.5, lng: 130.5 } });

describe('여행 공통 후보', () => {
    it('모든 카테고리는 날짜 없이 저장·백업 왕복할 수 있다', () => {
        for (const category of Object.keys(STOP_ICON_LABELS)) {
            const trip = createTrip('날짜 미정 여행');
            trip.candidates = [{ ...fresh().candidates![0], category: category as keyof typeof STOP_ICON_LABELS }];
            const restored = parseTrip(JSON.parse(JSON.stringify(trip)));
            expect(restored.days).toHaveLength(0);
            expect(restored.candidates![0].category).toBe(category);
        }
    });
    it('날짜를 삭제해도 후보함은 유지된다', () => {
        const trip = fresh();
        const candidates = trip.candidates;
        trip.days = [];
        expect(validateTrip(trip).candidates).toEqual(candidates);
    });
    it('후보를 유지하고 지정 장소 바로 뒤에 삽입하며 원본을 변경하지 않는다', () => {
        const trip = fresh();
        const options = { ...input(trip), afterStopId: trip.days[0].stops[0].id };
        const result = scheduleCandidate(trip, options);
        expect(result.trip.days[0].stops[1]).toEqual(result.stop);
        expect(result.stop.sourceCandidateId).toBe(options.candidateId);
        expect(result.stop.id).not.toBe(options.candidateId);
        expect(result.stop.start).toBe('12:00');
        expect(result.stop.mode).toBe('walking');
        expect(result.trip.candidates).toHaveLength(trip.candidates!.length);
        expect(trip.days[0].stops).not.toContainEqual(result.stop);
        expect(validateTrip(result.trip).days[0].stops[1].sourceCandidateId).toBe(options.candidateId);
    });
    it('다른 날짜·맨 앞·맨 뒤에도 삽입할 수 있다', () => {
        const trip = fresh();
        const front = scheduleCandidate(trip, { ...input(trip), dayId: trip.days[1].id });
        expect(front.trip.days[1].stops[0].id).toBe(front.stop.id);
        const lastDay = trip.days[2];
        const end = scheduleCandidate(trip, { ...input(trip), dayId: lastDay.id, afterStopId: lastDay.stops.at(-1)!.id });
        expect(end.trip.days[2].stops.at(-1)!.id).toBe(end.stop.id);
    });
    it('같은 날짜에 재방문을 추가하고 삭제된 삽입 기준은 거부한다', () => {
        const first = scheduleCandidate(fresh(), input());
        const repeated = scheduleCandidate(first.trip, input(first.trip));
        expect(repeated.stop.id).not.toBe(first.stop.id);
        expect(repeated.stop.sourceCandidateId).toBe(first.stop.sourceCandidateId);
        expect(() => scheduleCandidate(fresh(), { ...input(), afterStopId: 'deleted' })).toThrow('삭제');
        expect(() => scheduleCandidate(fresh(), { ...input(), dayId: 'deleted' })).toThrow('변경');
    });
    it('후보를 삭제해도 등록한 일정은 유지된다', () => {
        const result = scheduleCandidate(fresh(), input());
        result.trip.candidates = [];
        expect(validateTrip(result.trip).days[0].stops[0].id).toBe(result.stop.id);
    });
});

describe('길찾기 목적지', () => {
    it('예전 백업의 도착 지점·당일 후보 값은 읽을 때 버리고 장소 좌표·검색어를 쓴다', () => {
        const trip = fresh();
        const stop = trip.days[0].stops[1];
        Object.assign(stop, { arrival: { type: 'parking', name: '동문 주차장', lat: 31.123, lng: 130.456 }, candidateIds: ['x'], selectedCandidateId: 'x' });
        const restored = parseTrip(JSON.parse(JSON.stringify(trip))).days[0].stops[1];
        expect('arrival' in restored || 'candidateIds' in restored || 'selectedCandidateId' in restored).toBe(false);
        expect(stopPosition(restored)).toEqual({ lat: stop.lat, lng: stop.lng });
        expect(stopDestination(restored)).toBe(stop.query);
    });
});
