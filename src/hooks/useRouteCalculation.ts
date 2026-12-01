import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { routeClient, routeKey, type RouteResult } from '../lib/routes';
import type { Stop } from '../types';

export function useRouteCalculation(stops: Stop[]) {
    const [routesVisible, setRoutesVisible] = useState(false);
    const routingKey = routeKey(stops);
    const routeRequest = useRef(0);
    const routeBusy = useRef(false);
    const [routeState, setRouteState] = useState<{ key: string; loading: boolean; results: RouteResult[]; error: string; diagnostic?: string } | null>(null);
    const currentRoute = routeState?.key === routingKey ? routeState : null;
    // 경로 데이터는 보관하고 지도에 그리는 것만 끕니다. 다시 표시할 때 재조회하지 않습니다.
    const routeResults = routesVisible ? currentRoute?.results : undefined;
    const hasRoutePaths = !!currentRoute?.results.some(result => result.data?.path.length);
    // 날짜·위치·순서·이동수단 변경 시 이전 응답과 남은 요청을 무효화합니다. 자동 호출은 하지 않습니다.
    const invalidateRequest = useCallback(() => { routeRequest.current++; }, []);
    useLayoutEffect(() => {
        routeBusy.current = false;
        return invalidateRequest;
    }, [routingKey, invalidateRequest]);
    const restore = useEffectEvent(() => {
        setRoutesVisible(false);
        const saved = routeClient.peek(stops);
        if (saved) setRouteState({ key: routingKey, loading: false, results: saved, error: '' });
    });
    useEffect(() => { restore(); }, [routingKey]);
    const calculateRoutes = async (refresh = false) => {
        if (routeBusy.current || stops.length < 2) return;
        setRoutesVisible(true);
        routeBusy.current = true;
        const requestId = ++routeRequest.current;
        setRouteState({ key: routingKey, loading: true, results: currentRoute?.results ?? [], error: '' });
        try {
            const response = await routeClient.calculate(stops, () => routeRequest.current === requestId, { refresh });
            if (routeRequest.current !== requestId) return;
            setRouteState({ key: routingKey, loading: false, ...response, results: response.error && !response.results.length ? currentRoute?.results ?? [] : response.results });
        } catch {
            if (routeRequest.current === requestId) setRouteState({ key: routingKey, loading: false, results: [], error: '경로 계산을 시작하지 못했습니다. 잠시 후 다시 시도하세요.' });
        } finally {
            if (routeRequest.current === requestId) routeBusy.current = false;
        }
    };
    return { currentRoute, routeResults, routesVisible, setRoutesVisible, hasRoutePaths, calculateRoutes, hadRoute: !!routeState };
}
