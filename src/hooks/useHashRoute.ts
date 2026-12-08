// 주소의 # 뒷부분으로 화면을 나누는 아주 작은 라우터.
//  #/            → 여행 목록(첫 화면)
//  #/trip/<id>   → 여행 화면
// 해시 방식은 서버 설정(새로고침 시 index.html 로 돌려보내기) 없이도 정적 배포에서 동작하고, 뒤로가기도 자연스럽습니다.

import { useCallback, useMemo, useSyncExternalStore, type SetStateAction } from 'react';

type Route = { page: 'home' } | { page: 'account' } | { page: 'admin' } | { page: 'places'; tripId?: string; dayId?: string } | { page: 'trip'; id: string };

/** 해시 문자열 → 화면 정보. 알 수 없는 해시(예: Supabase 로그인 토큰 #access_token=…)는 첫 화면으로 봅니다. */
function parseHash(hash: string): Route {
    const [path, query] = hash.split('?', 2);
    const explorer = /^#\/places(?:\/([A-Za-z0-9_-]{1,100}))?$/.exec(path);
    if (explorer) return { page: 'places', tripId: explorer[1], dayId: new URLSearchParams(query).get('day') ?? undefined };
    if (path === '#/account') return { page: 'account' };
    if (path === '#/admin') return { page: 'admin' };
    const match = /^#\/trip\/([A-Za-z0-9_-]{1,100})$/.exec(path);
    return match ? { page: 'trip', id: match[1] } : { page: 'home' };
}

/** hashchange 이벤트 구독 (useSyncExternalStore 규약: 구독 해제 함수를 반환) */
function subscribe(onChange: () => void) {
    window.addEventListener('hashchange', onChange);
    window.addEventListener('trip-location-change', onChange);
    return () => {
        window.removeEventListener('hashchange', onChange);
        window.removeEventListener('trip-location-change', onChange);
    };
}

let acceptedHash = typeof window === 'undefined' ? '' : window.location.hash;
const guardListeners = new Set<() => void>();
export const dirtyEditors = new Set<object>();

export function watchHashNavigation(confirmLeave: () => Promise<boolean>) {
    acceptedHash = location.hash;
    let pending = false;
    const onHash = async () => {
        const next = location.hash;
        if (next === acceptedHash) return;
        if (dirtyEditors.size || pending) {
            if (pending) return;
            pending = true;
            try {
                if (!await confirmLeave()) {
                    history.pushState(null, '', acceptedHash || '#/');
                    return;
                }
                dirtyEditors.clear();
                history.replaceState(history.state, '', next || '#/');
            } finally {
                pending = false;
            }
        }
        acceptedHash = location.hash;
        window.dispatchEvent(new Event('trip-history-navigation'));
        window.dispatchEvent(new Event('trip-location-change'));
    };
    window.addEventListener('hashchange', onHash);
    guardListeners.add(onHash);
    return () => {
        window.removeEventListener('hashchange', onHash);
        guardListeners.delete(onHash);
    };
}

const getHash = () => guardListeners.size ? acceptedHash : location.hash;

/** Edit only this screen's parameters. Typing and derived UI changes can replace the current history entry. */
function useUrlState<T>(key: string, fallback: T, decode: (value: string) => T, encode: (value: T) => string | null, replace = false) {
    const hash = useSyncExternalStore(subscribe, getHash);
    const path = hash.split('?')[0];
    const param = new URLSearchParams(hash.split('?')[1]).get(key);
    const value = param === null ? fallback : decode(param);
    const set = useCallback((action: SetStateAction<T>) => {
        if (location.hash.split('?')[0] !== path) return;
        const params = new URLSearchParams(location.hash.split('?')[1]);
        const current = params.get(key);
        const next = encode(typeof action === 'function' ? (action as (value: T) => T)(current === null ? fallback : decode(current)) : action);
        if (current === next) return;
        if (next === null) params.delete(key);
        else params.set(key, next);
        const query = params.toString();
        const target = (path.startsWith('#/') ? path : '#/') + (query ? '?' + query : '');
        if (replace) history.replaceState(history.state, '', target);
        else history.pushState({ tripOpenedParam: key }, '', target);
        acceptedHash = location.hash;
        window.dispatchEvent(new Event('trip-location-change'));
    }, [key, fallback, decode, encode, path, replace]);
    return [value, set] as const;
}

/** 닫기 버튼은 앱에서 연 화면이면 뒤로, 직접 접속한 주소라면 목록으로 교체합니다. */
export function closeUrlPanel(key: string) {
    const [path, query] = location.hash.split('?', 2);
    const params = new URLSearchParams(query);
    if (!params.has(key)) return;
    if (history.state?.tripOpenedParam === key && !dirtyEditors.size) {
        history.back();
        return;
    }
    params.delete(key);
    const rest = params.toString();
    history.replaceState(null, '', path + (rest ? '?' + rest : ''));
    acceptedHash = location.hash;
    window.dispatchEvent(new Event('trip-location-change'));
}

const identity = (value: string) => value;
const nonempty = (value: string) => value || null;
export function useUrlText(key: string, fallback = '', replace = false) {
    return useUrlState(key, fallback, identity, nonempty, replace);
}

const parseJson = (raw: string): unknown => {
    try { return JSON.parse(raw); } catch { return undefined; }
};
export function useUrlJson<T>(key: string, fallback: T, valid: (value: unknown) => boolean, replace = false) {
    const [raw, setRaw] = useUrlText(key, '', replace);
    const parsed = useMemo(() => parseJson(raw), [raw]);
    const value = valid(parsed) ? parsed as T : fallback;
    const set = (action: SetStateAction<T>) => setRaw(previous => {
        const old = parseJson(previous);
        const next = typeof action === 'function' ? (action as (value: T) => T)(valid(old) ? old as T : fallback) : action;
        return next == null || next === false ? '' : JSON.stringify(next);
    });
    return [value, set] as const;
}

export const NO_FILTERS: string[] = [];
export const isStringList = (value: unknown) => Array.isArray(value) && value.every(item => typeof item === 'string');
export const isRegion = (value: unknown) => !!value && typeof value === 'object' && 'region' in value && 'area' in value
    && typeof value.region === 'string' && typeof value.area === 'string';

/** 현재 화면 정보. 해시가 바뀌면 자동으로 다시 렌더링됩니다. */
export function useHashRoute(): Route {
    // useSyncExternalStore: 브라우저 주소처럼 React 밖에 있는 값을 안전하게 구독하는 표준 훅
    const hash = useSyncExternalStore(subscribe, getHash);
    return parseHash(hash);
}

/** 첫 화면으로 이동 */
export const goHome = () => {
    location.hash = '#/';
};

/** 여행 화면으로 이동 */
export const goTrip = (id: string) => {
    location.hash = `#/trip/${id}`;
};
