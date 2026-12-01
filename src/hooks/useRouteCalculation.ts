import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { routeClient, routeKey, type RouteResult } from '../lib/routes';
import type { Stop } from '../types';

interface RestoredRoute {
    key: string;
    results: RouteResult[] | null;
}

function createRouteRestoration() {
    let snapshot: RestoredRoute | null = null;
    const listeners = new Set<() => void>();
    return {
        getSnapshot: () => snapshot,
        subscribe(listener: () => void) {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
        },
        restore(key: string, stops: Stop[]) {
            routeClient.pruneStoredPaths();
            snapshot = { key, results: routeClient.peek(stops) };
            listeners.forEach(listener => listener());
        },
    };
}

export function useRouteCalculation(stops: Stop[]) {
    const routingKey = routeKey(stops);
    const [restoration] = useState(createRouteRestoration);
    const restored = useSyncExternalStore(restoration.subscribe, restoration.getSnapshot);
    // 같은 경로로 돌아와도 복원 결과는 새 세대입니다. 이전 세대의 표시 설정과 조회 결과를 재사용하지 않습니다.
    const [visibility, setVisibility] = useState<{ scope: RestoredRoute | null; visible: boolean } | null>(null);
    const routesVisible = restored?.key === routingKey && visibility?.scope === restored && visibility.visible;
    const setRoutesVisible = (next: boolean | ((visible: boolean) => boolean)) => {
        setVisibility(previous => ({ scope: restored, visible: typeof next === 'function' ? next(previous?.scope === restored && previous.visible) : next }));
    };
    const routeRequest = useRef(0);
    const routeBusy = useRef(false);
    const [routeState, setRouteState] = useState<{ key: string; scope: RestoredRoute | null; loading: boolean; results: RouteResult[]; error: string; diagnostic?: string } | null>(null);
    const currentRoute = routeState?.key === routingKey && routeState.scope === restored ? routeState
        : restored?.key === routingKey && restored.results ? { key: routingKey, scope: restored, loading: false, results: restored.results, error: '', diagnostic: undefined } : null;
    // 경로 데이터는 보관하고 지도에 그리는 것만 끕니다. 다시 표시할 때 재조회하지 않습니다.
    const routeResults = routesVisible ? currentRoute?.results : undefined;
    const hasRoutePaths = !!currentRoute?.results.some(result => result.data?.path.length);
    // 날짜·위치·순서·이동수단 변경 시 이전 응답과 남은 요청을 무효화합니다. 자동 호출은 하지 않습니다.
    const invalidateRequest = useCallback(() => { routeRequest.current++; }, []);
    useLayoutEffect(() => {
        routeBusy.current = false;
        return invalidateRequest;
    }, [routingKey, invalidateRequest]);
    const restore = useEffectEvent(() => { restoration.restore(routingKey, stops); });
    useEffect(() => { restore(); }, [routingKey]);
    const calculateRoutes = async (refresh = false) => {
        if (routeBusy.current || stops.length < 2) return;
        setRoutesVisible(true);
        routeBusy.current = true;
        const requestId = ++routeRequest.current;
        setRouteState({ key: routingKey, scope: restored, loading: true, results: currentRoute?.results ?? [], error: '' });
        try {
            const response = await routeClient.calculate(stops, () => routeRequest.current === requestId, { refresh });
            if (routeRequest.current !== requestId) return;
            setRouteState({ key: routingKey, scope: restored, loading: false, ...response, results: response.error && !response.results.length ? currentRoute?.results ?? [] : response.results });
        } catch {
            if (routeRequest.current === requestId) setRouteState({ key: routingKey, scope: restored, loading: false, results: [], error: '경로 계산을 시작하지 못했습니다. 잠시 후 다시 시도하세요.' });
        } finally {
            if (routeRequest.current === requestId) routeBusy.current = false;
        }
    };
    return { currentRoute, routeResults, routesVisible, setRoutesVisible, hasRoutePaths, calculateRoutes, hadRoute: !!routeState };
}
