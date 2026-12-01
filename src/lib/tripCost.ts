import type { Day } from '../types';

/**
 * 하루 비용 합계 (여행 통화 기준).
 * 1인당 금액은 인원수를 곱하고, 차량·전체 금액과 추가 고정비는 1회만 더합니다.
 */
export function dayCost(day: Day, travelers: number): number {
    return day.stops.reduce(
        (sum, stop) => sum + stop.amount * (stop.unit === 'adult' ? travelers : 1) + stop.extraAmount,
        0,
    );
}
