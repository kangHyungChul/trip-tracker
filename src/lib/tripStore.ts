// 여러 여행의 기기 저장소 관리.
//  - 여행 ID 목록은 TRIP_INDEX_KEY 에, 각 여행은 tripKey(id) 에 따로 저장합니다.
//    (한 여행 데이터가 깨져도 다른 여행에 영향이 없고, 탭 간 변경 감지도 여행 단위로 할 수 있음)

import { errorMessage } from './errors';
import { LOCAL_WRITER_VERSION, toTripPayload } from './tripPayload';
import { isRecord } from './record';
import { parseTrip } from './trip';
import {
    lastDayKey, readItem, removeItem, syncKey, TRIP_INDEX_KEY, tripKey, writeItem,
} from './storage';
import type { Trip } from '../types';


/** 기기에 둘 수 있는 여행 개수 상한 (localStorage 용량 약 5MB 고려) */
export const MAX_TRIPS = 50;

/** 여행 1개 읽기 결과: 정상 / 저장값 없음 / 손상(원문 보존) */
export type StoredTrip =
    | { status: 'ok'; id: string; trip: Trip; currentWriter: boolean; raw: string }
    | { status: 'missing'; id: string }
    | { status: 'broken'; id: string; raw: string; error: string };

const tripRoleKey = (id: string) => `trip-tracker:trip-role:${id}`;
export type TripPermission = 'owner' | 'editor' | 'viewer';
export const tripPermission = (id: string): TripPermission => {
    const role = readItem(tripRoleKey(id));
    return role === 'editor' || role === 'viewer' ? role : 'owner';
};
export const isTripOwner = (id: string) => tripPermission(id) === 'owner';
export const setTripPermission = (id: string, role: TripPermission) => writeItem(tripRoleKey(id), role);

/** 여행 ID 목록 읽기. 형식이 깨졌으면 빈 목록 */
export function listTripIds(): string[] {
    try {
        const value = JSON.parse(readItem(TRIP_INDEX_KEY) ?? '[]') as unknown;
        return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
    } catch {
        return [];
    }
}

/** 여행 ID 목록 저장 */
const writeIds = (ids: string[]) => writeItem(TRIP_INDEX_KEY, JSON.stringify(ids));

/** 여행 1개 읽기 (예전 형식이면 자동 변환. 저장 키의 ID 를 여행 ID 로 고정) */
export function readTrip(id: string): StoredTrip {
    const raw = readItem(tripKey(id));
    if (raw === null) return { status: 'missing', id };
    try {
        const payload: unknown = JSON.parse(raw);
        const currentWriter = isRecord(payload) && payload.writerVersion === LOCAL_WRITER_VERSION;
        return { status: 'ok', id, raw, currentWriter, trip: parseTrip(payload, { id }) };
    } catch (error) {
        return { status: 'broken', id, raw, error: errorMessage(error) };
    }
}

/** 모든 여행 읽기 (첫 화면 목록용, 목록 순서대로) */
export const readAllTrips = (): StoredTrip[] => listTripIds().map(readTrip);

/**
 * 여행 저장. 목록에 없던 여행이면 목록 맨 앞에 추가합니다.
 * @returns localStorage 저장 성공 여부
 */
export function writeTrip(trip: Trip, currentWriter = true): boolean {
    const saved = writeItem(tripKey(trip.id), JSON.stringify(toTripPayload(trip, currentWriter)));
    const ids = listTripIds();
    if (!ids.includes(trip.id)) writeIds([trip.id, ...ids]);
    return saved;
}

/** 기기 캐시에서 여행 삭제 (클라우드 삭제는 lib/sync.ts 의 removeTrip 이 담당) */
export function deleteTrip(id: string): void {
    writeIds(listTripIds().filter(item => item !== id));
    removeItem(tripKey(id));
    removeItem(tripRoleKey(id));
    removeItem(lastDayKey(id));
    removeItem(syncKey(id)); // 동기화 기록도 함께 정리
}

/** 새 여행을 더 만들 수 있는지 */
export const canAddTrip = () => listTripIds().length < MAX_TRIPS;
