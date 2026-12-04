// 좌표가 없는 장소 후보의 위치를 Google 장소 검색으로 자동으로 찾아 채우는 훅.
// 예전 버전에서 옮겨 온 데이터 중 예시 여행에 없던 가게(직접 추가했던 가게)가 대상입니다.
// 한 번 시도한 가게는 페이지를 새로고침하기 전까지 다시 시도하지 않습니다. (요금·반복 오류 방지)

import { errorMessage } from '../lib/errors';
import { useEffect, useRef } from 'react';
import { resolveLocationWithFallback } from '../lib/placeLookup';
import type { Trip } from '../types';

/** 이미 조회한 후보 (여행 ID, 후보 ID, 검색어). 모듈 변수라 화면을 오가도 유지됩니다. */
const attempted = new Set<string>();

export function useAutoLocateCandidates(
    trip: Trip,
    update: (recipe: (current: Trip) => Trip) => void,
    ready: boolean,
    toast: (message: string) => void,
) {
    // 화면이 사라진 뒤에는 결과를 반영하지 않기 위한 표시
    // (사라진 화면의 오래된 데이터로 저장하면 새 화면의 수정 내용을 덮어쓸 수 있음)
    const mounted = useRef(false);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    useEffect(() => {
        if (!ready) return;
        // 아직 조회하지 않은 위치 미정 후보만 대상으로 합니다.
        const pending = (trip.candidates ?? [])
                .filter(candidate => candidate.lat === null && !candidate.catalogPlaceId && !candidate.id.startsWith('catalog-'))
                .map(candidate => ({ candidate, key: `${trip.id}:${candidate.id}:${candidate.query}:${candidate.localQuery ?? ''}` }))
                .filter(item => !attempted.has(item.key));
        if (!pending.length) return;
        pending.forEach(item => attempted.add(item.key));

        // 비동기 함수를 바로 실행 (effect 자체는 async 일 수 없음)
        void (async () => {
            let found = 0;
            let missing = 0;
            for (const { candidate, key } of pending) {
                if (!mounted.current) {
                    attempted.delete(key); // 다음에 화면이 열리면 다시 시도
                    continue;
                }
                try {
                    const place = await resolveLocationWithFallback(candidate.query, candidate.localQuery);
                    if (!mounted.current) {
                        attempted.delete(key);
                        continue;
                    }
                    if (!place) {
                        missing += 1;
                        continue;
                    }
                    found += 1;
                    // 그사이 사용자가 직접 위치를 지정했을 수 있으므로 여전히 null 인 경우에만 채웁니다.
                    update(current => ({
                        ...current,
                        candidates: current.candidates?.map(item => (item.id === candidate.id && item.lat === null && item.query === candidate.query && item.localQuery === candidate.localQuery ? { ...item, lat: place.lat, lng: place.lng } : item)) ?? [],
                    }));
                } catch (error) {
                    // API 미사용 설정·키 제한 같은 공통 오류는 반복해도 실패하므로 중단합니다.
                    toast('후보 위치 자동 조회 실패: ' + (errorMessage(error)));
                    return;
                }
            }
            if (mounted.current && (found || missing)) {
                toast(`후보 위치 ${found}곳을 지도에 표시했습니다.${missing ? ` ${missing}곳은 찾지 못했습니다. 편집에서 구글지도 URL로 지정하세요.` : ''}`);
            }
        })();
    }, [ready, trip, update, toast]);
}
