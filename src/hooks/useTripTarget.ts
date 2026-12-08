// 장소 탐색에서 '일정에 담기' 대상(여행·날짜)을 고르고, 고른 날짜에 장소를 저장합니다.
//  - 편집할 수 있는 여행만 대상이 됩니다. (보기 전용·접근이 막힌 여행 제외)
//  - 로그인 상태면 동기화 후 목록을 새로 읽습니다.

import { useEffect, useState } from 'react';
import { stopPosition } from '../lib/itinerary';
import { scheduleCatalogPlace, type CatalogPlace } from '../lib/placeCatalog';
import { lastDayKey, lastPlaceScheduleTripKey, readItem, writeItem } from '../lib/storage';
import { markDirty, onSyncEvent, syncAll } from '../lib/sync';
import { readMeta } from '../lib/syncMetadata';
import { validateTrip } from '../lib/trip';
import { readAllTrips, readTrip, tripPermission, writeTrip } from '../lib/tripStore';

function readEditableTrips() {
    return readAllTrips().flatMap(item => item.status === 'ok' && tripPermission(item.id) !== 'viewer' && !readMeta(item.id)?.accessBlocked ? [item.trip] : []);
}

/** 기기에 저장된 여행의 날짜에 등록 장소를 일정으로 추가하고 동기화 대상으로 표시합니다. 실패하면 안내 문구로 throw 합니다. */
function addCatalogPlaceToTrip(place: CatalogPlace, tripId: string, dayId: string, afterStopId?: string) {
    if (tripPermission(tripId) === 'viewer') throw new Error('이 여행은 보기 권한만 있습니다.');
    if (readMeta(tripId)?.accessBlocked) throw new Error('이 여행은 현재 편집할 수 없습니다.');
    const stored = readTrip(tripId);
    if (stored.status !== 'ok') throw new Error('여행을 불러오지 못했습니다.');
    const result = scheduleCatalogPlace(stored.trip, place, dayId, afterStopId);
    const next = validateTrip({ ...result.trip, updatedAt: new Date().toISOString() });
    if (!writeTrip(next)) throw new Error('기기에 일정을 저장하지 못했습니다.');
    markDirty(tripId);
    writeItem(lastDayKey(tripId), dayId);
    writeItem(lastPlaceScheduleTripKey(), tripId);
    return next;
}

export function useTripTarget({ authenticated, initialTripId, initialDayId }: { authenticated: boolean; initialTripId?: string; initialDayId?: string }) {
    const [trips, setTrips] = useState(readEditableTrips);
    useEffect(() => {
        if (!authenticated) return;
        let active = true;
        const refresh = () => { if (active) setTrips(readEditableTrips()); };
        const unsubscribe = onSyncEvent(event => { if (event.type === 'remote' || event.type === 'access-blocked' || event.type === 'permission') refresh(); });
        void syncAll().then(refresh, refresh);
        return () => { active = false; unsubscribe(); };
    }, [authenticated]);

    const plannable = trips.filter(trip => trip.days.length);
    const [recentTripId, setRecentTripId] = useState(() => readItem(lastPlaceScheduleTripKey()));
    const [tripId, setTripId] = useState('');
    const [dayId, setDayId] = useState('');
    const latestEdited = plannable.reduce<typeof plannable[number] | undefined>((latest, item) =>
        !latest || (item.updatedAt ?? '') > (latest.updatedAt ?? '') ? item : latest, undefined);
    const trip = plannable.find(item => item.id === tripId) ?? plannable.find(item => item.id === initialTripId)
        ?? plannable.find(item => item.id === recentTripId) ?? latestEdited;
    const days = trip?.days ?? [];
    /** 일정 화면에서 특정 날짜로 들어왔으면 그 날짜에 고정합니다. */
    const fixedDay = trip && trip.id === initialTripId && initialDayId ? days.find(item => item.id === initialDayId) : undefined;
    const recentDay = trip && readItem(lastDayKey(trip.id));
    const day = fixedDay || days.find(item => item.id === dayId) || days.find(item => item.id === recentDay) || days[0];
    const origin = trips.find(item => item.id === initialTripId);
    const initialStop = origin?.days.find(item => item.id === initialDayId)?.stops[0] ?? origin?.days.find(item => item.stops.length)?.stops[0];

    return {
        trips: plannable, trip, days, day, fixedDay,
        /** 지도를 처음 열 위치: 들어온 날짜(없으면 여행)의 첫 일정 */
        initialPosition: initialStop && stopPosition(initialStop),
        selectTrip: (id: string) => { setTripId(id); setDayId(''); },
        selectDay: setDayId,
        add: (place: CatalogPlace, afterStopId?: string) => {
            if (!trip || !day) throw new Error('일정을 담을 날짜를 골라 주세요.');
            try {
                const next = addCatalogPlaceToTrip(place, trip.id, day.id, afterStopId);
                setTrips(items => items.map(item => item.id === next.id ? next : item));
                setRecentTripId(trip.id);
            } catch (problem) {
                setTrips(readEditableTrips());
                throw problem;
            }
        },
    };
}

export type TripTarget = ReturnType<typeof useTripTarget>;
