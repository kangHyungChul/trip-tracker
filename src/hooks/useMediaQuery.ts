// CSS 미디어 쿼리가 지금 맞는지(true/false)를 React 상태처럼 쓰는 훅.
// 화면 크기가 바뀌어 결과가 달라지면 자동으로 다시 렌더링됩니다.

import { useSyncExternalStore } from 'react';

// 화면 전환 기준 폭. index.css 의 @theme --breakpoint-* 와 같은 값이어야 합니다.
// `not all and (min-width: …)` = “폭이 … 이상이 아닐 때”
/** 휴대폰: Tailwind `max-phone:`(481px 미만)과 같은 조건. 글자·버튼을 줄이는 세부 조정에 씁니다. */
export const PHONE_QUERY = 'not all and (min-width: 30.0625rem)';
/** 지도 + 바텀시트 구성 (768px 미만). 여행·장소 탐색·관리자 화면이 같은 기준을 씁니다. */
export const SHEET_QUERY = 'not all and (min-width: 48rem)';
/** PC 구성: 왼쪽 목록 + 오른쪽 지도 (Tailwind `tab:` 경계 851px 이상) */
export const DESKTOP_QUERY = '(min-width: 53.1875rem)';

export function useMediaQuery(query: string): boolean {
    return useSyncExternalStore(
        // subscribe: 조건 결과가 바뀔 때(change) React 에 알려 줍니다. 반환 함수는 구독 해제
        notify => {
            const list = window.matchMedia(query);
            list.addEventListener('change', notify);
            return () => list.removeEventListener('change', notify);
        },
        // getSnapshot: 현재 결과
        () => window.matchMedia(query).matches,
    );
}
