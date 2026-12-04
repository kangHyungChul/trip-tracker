import { describe, expect, it } from 'vitest';
import { applyCoordinateChanges, coordinateTargets } from '../components/CoordinateCorrection';
import { stopDestination } from './itinerary';
import { gmaps } from './links';
import { businessStatus, effectiveStop, localDateTime } from './planning';
import { buildRouteBatches } from './routeRequests';
import { blankCandidate, blankStop, parseTrip, validateTrip } from './trip';
import seed from '../test/fixtures/legacy-trip.json';

describe('여행 현장 기능', () => {
    it('버전 3 백업을 검증하고 복원할 때 교통·후보·영업 정보를 보존한다', () => {
        const trip = parseTrip(seed);
        trip.timeZone = 'Asia/Tokyo';
        const candidate = { ...blankCandidate(), id: 'dinner-option', name: '저녁 후보', query: 'Hakodate dinner', lat: 41.77, lng: 140.73, businessHours: { close: '21:00' } };
        trip.candidates?.push(candidate);
        const stop = trip.days[0].stops[0];
        Object.assign(stop, { mode: 'transit', transport: { service: '노면전차', line: '2' }, candidateIds: [candidate.id], selectedCandidateId: candidate.id });
        const restored = validateTrip(JSON.parse(JSON.stringify(trip)));
        const saved = restored.days[0].stops[0];
        const effective = effectiveStop(saved, new Map(restored.candidates?.map(place => [place.id, place])));
        expect(saved.title).toBe(stop.title);
        expect(saved.transport?.line).toBe('2');
        expect(effective.title).toBe(candidate.name);
        expect(effective.businessHours?.close).toBe('21:00');
        expect(gmaps(stopDestination(effective), true, effective.mode)).toContain('destination=41.77%2C140.73&travelmode=transit');
        expect(localDateTime(restored.timeZone, new Date('2026-12-29T15:30:00Z'))).toEqual({ date: '2026-12-30', time: '00:30' });
    });

    it('대중교통 구간을 각각 요청하고 날짜별 특별 영업을 우선한다', () => {
        const start = { ...blankStop(), lat: 41.77, lng: 140.73 };
        const transit = { ...start, mode: 'transit' as const };
        const batches = buildRouteBatches([start, transit, { ...transit, lat: 41.79 }]);
        expect(batches.map(batch => batch.request.travelMode)).toEqual(['TRANSIT', 'TRANSIT']);
        expect(batches.every(batch => !batch.request.intermediates)).toBe(true);
        const hours = { open: '10:00', close: '21:00', closedWeekdays: '화', exceptions: '2026-12-29 10:00-18:00 17:30' };
        expect(businessStatus(hours, '2026-12-29', '17:45', '18:10')).toContain('주문 마감 후 도착');
        expect(businessStatus(hours, '2026-12-22', '17:45', '')).toBe('방문일 휴무');
    });

    it('전체 동선에서 수정된 좌표만 반영하고 조회 후 편집된 항목은 건너뛴다', () => {
        const trip = parseTrip(seed);
        const [first, second] = coordinateTargets(trip).filter(target => target.type === 'stop');
        trip.days[0].stops[1].lat = 20;
        const corrected = applyCoordinateChanges(trip, [
            { target: first, point: { lat: 41.9, lng: 140.5 } },
            { target: second, point: { lat: 41.8, lng: 140.6 } },
        ]);
        expect(corrected.applied).toBe(1);
        expect(corrected.trip.days[0].stops[0].lat).toBe(41.9);
        expect(corrected.trip.days[0].stops[1].lat).toBe(20);
    });
});
