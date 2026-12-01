import { ChevronDown, ChevronUp, Route } from 'lucide-react';
import type { Stop } from '../types';
import type { useRouteCalculation } from '../hooks/useRouteCalculation';
import { formatRouteDistance, formatRouteDuration, routeProgress } from '../lib/routes';
import { modeLabels } from '../lib/planning';
import { stopCoordinates } from '../lib/itinerary';
import { mapsDirections } from '../lib/links';
import { ExternalLink } from './common';

export const MAP_ICON_BUTTON = 'grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-paper text-green shadow-card hover:bg-light';
export const ROUTE_COLORS = [
    { name: '자홍색', value: '#c026d3' },
    { name: '선홍색', value: '#e11d48' },
    { name: '보라색', value: '#6d28d9' },
    { name: '남색', value: '#172554' },
] as const;

interface Props {
    stops: Stop[];
    fill: boolean;
    desktop: boolean;
    bottomInset: number;
    open: boolean;
    setOpen: (open: boolean) => void;
    routeColor: string;
    setRouteColor: (color: string) => void;
    route: ReturnType<typeof useRouteCalculation>;
}

export function RoutePanel({ stops, fill, desktop, bottomInset, open: routePanelOpen, setOpen, routeColor, setRouteColor, route }: Props) {
    const { currentRoute, routesVisible, setRoutesVisible, hasRoutePaths, calculateRoutes, hadRoute } = route;
    const progress = routeProgress(currentRoute?.results ?? [], Math.max(0, stops.length - 1));
    const { confirmedLegs } = progress;
    return (
        <div className={fill ? `absolute top-3 left-3 ${routePanelOpen ? 'right-16 overflow-y-auto rounded-xl border border-line bg-paper p-3 shadow-card' : ''} z-[2]` : 'shrink-0 overflow-y-auto border-t border-line bg-paper px-4 py-2'} style={routePanelOpen ? { maxHeight: fill ? `max(120px, calc(100% - ${bottomInset + 24}px))` : desktop ? '40%' : undefined } : undefined}>
            <button type="button" className={fill && !routePanelOpen ? MAP_ICON_BUTTON : 'flex min-h-9 items-center gap-2 text-[12px] font-semibold'} onClick={() => setOpen(!routePanelOpen)} aria-label={routePanelOpen ? '경로 안내 접기' : '경로 안내 펼치기'} title={routePanelOpen ? '경로 안내 접기' : '경로 안내 펼치기'} aria-expanded={routePanelOpen} aria-controls="trip-route-panel">
                <Route className="size-[18px]" />
                {(!fill || routePanelOpen) && <><span>경로 안내</span>{currentRoute && !currentRoute.loading && <span className="font-normal text-muted">{confirmedLegs}/{Math.max(0, stops.length - 1)}개 구간</span>}{routePanelOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}</>}
            </button>
            <div id="trip-route-panel" hidden={!routePanelOpen}>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-muted">{stops.length < 2 ? '장소를 2곳 이상 추가하면 경로를 볼 수 있어요.' : '자동차 실선 · 도보 점선 · 교통 미반영'}</span>
                {stops.length > 1 && <button type="button" className="btn btn-mini" aria-pressed={hasRoutePaths && routesVisible} onClick={() => hasRoutePaths ? setRoutesVisible(visible => !visible) : void calculateRoutes()} disabled={currentRoute?.loading}>
                    {currentRoute?.loading ? '경로 계산 중…' : hasRoutePaths ? routesVisible ? '경로 숨기기' : '경로 표시하기' : currentRoute?.error ? '경로 다시 시도' : '경로 표시하기'}
                </button>}
                {hasRoutePaths && <button type="button" className="btn btn-mini" disabled={currentRoute?.loading} onClick={() => void calculateRoutes(true)}>
                    최신 경로 조회
                </button>}
            </div>
            <fieldset className="mt-2 mb-1">
                <legend className="mb-1 text-[11px] text-muted">경로 색상</legend>
                <div className="flex flex-wrap gap-1.5">
                    {ROUTE_COLORS.map(color => (
                        <label key={color.value} className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] ${routeColor === color.value ? 'border-green bg-light' : 'border-line'}`}>
                            <input type="radio" name="route-color" value={color.value} checked={routeColor === color.value} onChange={() => setRouteColor(color.value)} className="sr-only peer" />
                            <span className="flex items-center gap-1.5 rounded peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-green">
                                <span aria-hidden="true" className="h-1.5 w-5 rounded-full ring-2 ring-white" style={{ backgroundColor: color.value }} />
                                {color.name}
                            </span>
                        </label>
                    ))}
                </div>
            </fieldset>
            {currentRoute && !currentRoute.loading && !currentRoute.error && progress.hasMissingRoutes && (
                <p className="mt-2 text-[11px] leading-relaxed text-muted">
                    Google에서 일부 구간의 경로를 반환하지 않았습니다. 지원 지역·이동수단과 장소 좌표를 확인해 주세요.
                    한국 내 자동차·도보 경로는 제공되지 않습니다. 국내 이동은 네이버지도·카카오맵을 이용해 주세요.{' '}
                    <ExternalLink href="https://developers.google.com/maps/coverage">지역별 지원 범위</ExternalLink>
                </p>
            )}
            <div role="status" aria-live="polite" className="mt-1 text-[11px] text-muted">
                {!currentRoute && stops.length > 1 && `버튼을 누르면 일정 순서대로 경로를 계산합니다.${hadRoute ? ' 변경된 일정은 다시 계산해 주세요.' : ''}`}
                {currentRoute?.loading && '경로를 불러오고 있습니다.'}
                {currentRoute?.error && <span className="text-danger">{currentRoute.error}</span>}
                {currentRoute && !currentRoute.loading && !currentRoute.error && `${confirmedLegs}/${Math.max(0, stops.length - 1)}개 이동 구간 확인${confirmedLegs < stops.length - 1 ? ' · 경로 확인이 필요한 구간이 있어요.' : ''}`}
            </div>
            {currentRoute?.diagnostic && (
                <details className="mt-1 text-[11px]">
                    <summary className="cursor-pointer text-danger">오류 상세</summary>
                    <p className="mt-1 max-h-[100px] overflow-y-auto break-all whitespace-pre-wrap text-muted">{currentRoute.diagnostic}</p>
                </details>
            )}
            {currentRoute && !currentRoute.loading && (
                <details className="mt-1 text-[11px]">
                    <summary className="cursor-pointer text-green">구간별 이동 정보·길찾기</summary>
                    <div className="mt-2 max-h-[150px] overflow-y-auto overscroll-contain" data-sheet-nodrag="">
                        {stops.slice(1).map((stop, i) => {
                            const result = currentRoute?.results.find(r => r.batch.start <= i && r.batch.end > i);
                            const leg = result?.data?.legs[i - result.batch.start];
                            return <div key={`${stops[i].id}-${stop.id}`} className="flex flex-wrap items-center justify-between gap-1 border-b border-line py-1.5">
                                <span>{i + 1} → {i + 2} · {modeLabels[stop.mode]} · {leg ? `${formatRouteDuration(leg.durationMillis)} · ${formatRouteDistance(leg.distanceMeters)}` : result?.data?.geometryOnly ? '이전 경로' : '경로 확인 필요'}</span>
                                <ExternalLink href={mapsDirections(stopCoordinates(stop), stop.mode, stopCoordinates(stops[i]))}>구글지도</ExternalLink>
                            </div>;
                        })}
                        <p className="mt-2 text-muted">이동수단은 이전 장소에서 오는 구간 기준입니다. 주차장·출입구를 지정하면 해당 지점으로 안내합니다. 일정에 넣지 않은 후보는 동선에서 제외됩니다.</p>
                    </div>
                </details>
            )}
            {Array.from(new Set(currentRoute?.results.flatMap(r => r.data?.warnings ?? []) ?? [])).map(warning => <p key={warning} className="mt-1 text-[10px] text-muted">{warning}</p>)}
            </div>
        </div>
    );

}
