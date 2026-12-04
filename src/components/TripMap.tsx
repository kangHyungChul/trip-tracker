// 하루 일정을 Google 지도에 표시하는 컴포넌트 (@vis.gl/react-google-maps).
//  - 방문 장소: 아이콘·번호 핀 + 사용자가 요청한 실제 이동 경로
//  - 장소 후보: 카테고리 아이콘이 있는 별도 배지
//  - API 키가 없거나 로드에 실패하면 지도 대신 안내를 보여줍니다.

import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AdvancedMarker, APILoadingStatus, InfoWindow, Map, useMap } from '@vis.gl/react-google-maps';
import { Layers, LocateFixed, MapPinned, Settings } from 'lucide-react';
import { gmaps } from '../lib/links';
import { getCurrentPosition } from '../lib/geolocation';
import { errorMessage } from '../lib/errors';
import { groupByPosition, positionKey } from '../lib/coordinates';
import { useMaps } from '../hooks/useMaps';
import { useToast } from '../hooks/useToast';
import { ExternalLink } from './common';
import { StopIcon, stopIconName } from './StopIcon';
import { LoadingSkeleton } from './LoadingSkeleton';
import { PlaceMarker } from './PlaceMarker';
import { stopCategory } from '../lib/placeCategories';
import { BASE_MAP_OPTIONS, DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM, PLACE_MAP_ZOOM } from '../lib/googleMaps';
import { MAP_ICON_BUTTON, ROUTE_COLORS, type MapVariant } from './mapPresentation';
import { RoutePanel } from './RoutePanel';
import { MapClusters } from './MapClusters';
import { RoutePolylines } from './RoutePolylines';
import { MapFilterDialog } from './MapFilterDialog';
import type { useRouteCalculation } from '../hooks/useRouteCalculation';
import type { Candidate, Stop } from '../types';
import { arrivalLabel, currentCandidateId, stopDestination, stopPosition } from '../lib/itinerary';
import { type StopIcon as Category } from '../lib/stopIcons';

/** 지도 포커스 요청. 같은 항목을 다시 눌러도 동작하도록 매번 다른 nonce 를 붙입니다. */
export interface FocusRequest {
    id: string;
    nonce: number;
}

interface TripMapProps {
    stops: Stop[];
    candidates: Candidate[];
    /** 선택된 일정 또는 후보 ID */
    selectedId: string;
    focusRequest: FocusRequest | null;
    /** 핀·배지를 눌렀을 때 (목록에서 해당 카드 선택) */
    onSelect: (id: string) => void;
    onStopDetail: (id: string) => void;
    onCandidateDetail?: (id: string) => void;
    /** 키가 없을 때 설정 화면 열기 */
    onOpenSettings: () => void;
    /**
     * 휴대폰 전체화면 모드: 부모 영역을 꽉 채우고, 한 손가락으로 지도를 움직이며(greedy),
     * 상단 버튼을 지도 위에 띄웁니다. 아래에 바텀시트가 겹쳐 있다는 전제입니다.
     */
    variant?: MapVariant;
    /** 지도 아래쪽을 가리는 높이(px, 바텀시트). 위치 이동·전체 보기 때 이만큼을 피해 보이는 영역 가운데에 맞춥니다. */
    bottomInset?: number;
    routePanelOpen: boolean;
    onRoutePanelChange: (open: boolean) => void;
    mapControlsHidden?: boolean;
    route: ReturnType<typeof useRouteCalculation>;
    searchPins?: ReadonlySet<string>;
}

/** 이 지도의 ID. useMap(MAP_ID) 로 지도 인스턴스를 꺼낼 때 사용합니다. */
const MAP_ID = 'trip-map';
/** 처음 표시 위치·확대 수준 (표시할 일정이나 후보가 하나도 없을 때). 한국~일본이 한 화면에 보이는 넓은 지도 */
/** 지도 높이 (화면 크기별) */
const MAP_HEIGHT = 'h-[365px] max-tab:h-[310px] max-phone:h-[270px]';
/** 지도에 그릴 항목 하나 (일정 핀 또는 후보 배지) */
type MapItem =
    | { type: 'stop'; id: string; position: google.maps.LatLngLiteral; number: number; stop: Stop }
    | { type: 'candidate'; id: string; position: google.maps.LatLngLiteral; candidate: Candidate };

export function TripMap(props: TripMapProps) {
    const { status } = useMaps();
    return (
        // fill: 부모 높이를 꽉 채우고 테두리·둥근 모서리 없이 / 기본: 카드 모양
        <div className={props.variant === 'fill' ? 'relative h-full bg-paper' : props.variant === 'panel' ? 'relative flex h-full min-h-0 flex-col overflow-hidden bg-paper' : 'overflow-hidden rounded-xl border border-line bg-paper shadow-pop'}>
            {status === APILoadingStatus.LOADED ? (
                <GoogleTripMap {...props} />
            ) : (
                <>
                    {(props.variant ?? 'card') === 'card' && (
                        <div className="px-4 py-[13px] max-phone:p-[11px]">
                            <strong className="text-xs max-phone:text-xs">오늘의 이동 포인트</strong>
                        </div>
                    )}
                    <MapPlaceholder status={status} onOpenSettings={props.onOpenSettings} fill={props.variant === 'fill' || props.variant === 'panel'} />
                </>
            )}
        </div>
    );
}

/** 지도를 그릴 수 없을 때의 안내 영역 */
function MapPlaceholder({ status, onOpenSettings, fill }: { status: ReturnType<typeof useMaps>['status']; onOpenSettings: () => void; fill?: boolean }) {
    let body;
    if (status === 'no-key') {
        body = (
            <>
                <strong className="text-sm">지도를 연결해 주세요</strong>
                <p className="my-2 text-xs text-muted">
                    설정에서 지도 연결을 확인해 주세요. 구글지도 길찾기는 계속 이용할 수 있습니다.
                </p>
                <button type="button" className="btn btn-primary" onClick={onOpenSettings}><Settings className="icon" />지도 설정</button>
            </>
        );
    } else if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
        body = (
            <>
                <strong className="text-sm text-danger">지도를 불러오지 못했습니다</strong>
                <p className="my-2 text-xs text-muted">
                    인터넷 연결을 확인하고 잠시 후 다시 시도해 주세요. 문제가 계속되면 지도 설정을 확인해 주세요.
                </p>
                <button type="button" className="btn btn-outline" onClick={onOpenSettings}><Settings className="icon" />지도 설정</button>
            </>
        );
    } else {
        body = <LoadingSkeleton label="지도를 불러오는 중" shape="map" className="w-full max-w-sm" />;
    }
    // fill 모드: 아래쪽은 바텀시트가 가리므로 안내를 위쪽(items-start)에 둡니다.
    const layout = fill ? 'h-full place-items-start pt-10' : `${MAP_HEIGHT} place-items-center`;
    return <div className={`${layout} grid bg-sunken p-6 text-center`}><div>{body}</div></div>;
}

/** Google 지도 본체 (스크립트 로드 완료 후에만 렌더링) */
const mapItemGroupPosition = ([, [item]]: [string, MapItem[]]) => item.position;

function GoogleTripMap({ stops, candidates, selectedId, focusRequest, onSelect, onStopDetail, onCandidateDetail, variant = 'card', bottomInset = 0, searchPins, routePanelOpen, onRoutePanelChange, mapControlsHidden, route }: TripMapProps) {
    const fill = variant === 'fill';
    const desktop = variant === 'panel';
    const toast = useToast();
    const { config } = useMaps();
    // useMap(MAP_ID): 아래 <Map id={MAP_ID}> 가 만들어지면 그 google.maps.Map 인스턴스를 돌려줍니다. (그 전에는 null)
    const map = useMap(MAP_ID);
    /** 정보창을 열어 둔 항목 ID */
    const [infoOverride, setInfoOverride] = useState<{ request: FocusRequest | null; id: string | null } | null>(null);
    const infoId = infoOverride?.request === focusRequest ? infoOverride.id : map ? focusRequest?.id : null;
    const setInfoId = (id: string | null) => setInfoOverride({ request: focusRequest, id });
    const [showCandidates, setShowCandidates] = useState(false);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [hiddenCategories, setHiddenCategories] = useState<Set<Category>>(() => new Set());
    const categories = [...new Set([...stops.map(stopCategory), ...candidates.map(candidate => candidate.category)])];
    const toggleCategory = (category: Category, visible: boolean) => setHiddenCategories(previous => {
        const next = new Set(previous);
        if (visible) next.delete(category);
        else next.add(category);
        return next;
    });
    const resetFilters = () => {
        setHiddenCategories(new Set());
        setShowCandidates(true);
    };
    const [routeColor, setRouteColor] = useState<string>(ROUTE_COLORS[0].value);
    const [myPosition, setMyPosition] = useState<google.maps.LatLngLiteral | null>(null);
    const routeResults = searchPins ? undefined : route.routeResults;
    /** 지도 영역 요소 (목록에서 선택했을 때 지도가 화면 밖이면 스크롤하기 위해) */
    const regionRef = useRef<HTMLDivElement>(null);
    /** 최신 아래쪽 가림 높이 (fitAll 처럼 나중에 실행되는 함수에서 읽기 위해 ref 로 보관) */
    const insetRef = useRef(bottomInset);
    // 아래 effect 들보다 먼저 실행되도록 맨 앞에서 갱신합니다.
    useLayoutEffect(() => {
        insetRef.current = bottomInset;
    }, [bottomInset]);

    const items = useMemo<MapItem[]>(() => {
        const list: MapItem[] = stops.map((stop, index) => ({
            type: 'stop', id: stop.id, position: stopPosition(stop), number: index + 1, stop,
        }));
        const scheduled = new Set(stops.map(currentCandidateId));
        for (const candidate of candidates) {
            if (searchPins ? !searchPins.has(candidate.id) : !showCandidates && selectedId !== candidate.id) continue;
            if (scheduled.has(candidate.id) || candidate.lat === null || candidate.lng === null) continue;
            list.push({ type: 'candidate', id: candidate.id, position: { lat: candidate.lat, lng: candidate.lng }, candidate });
        }
        if (searchPins) return list.filter(item => searchPins.has(item.id));
        return list.filter(item => !hiddenCategories.has(item.type === 'stop' ? stopCategory(item.stop) : item.candidate.category));
    }, [stops, candidates, showCandidates, hiddenCategories, selectedId, searchPins]);

    const groups = useMemo(() => groupByPosition(items, item => item.position), [items]);
    const groupEntries = useMemo(() => [...groups], [groups]);

    /** 모든 핀·배지가 보이도록 확대·이동 */
    const fitAll = useCallback(() => {
        if (!map || !items.length) return;
        if (groups.size === 1 && !routeResults?.length) {
            map.setZoom(15);
            map.setCenter(shiftForInset(map, items[0].position, insetRef.current));
            return;
        }
        const bounds = new google.maps.LatLngBounds();
        items.forEach(item => bounds.extend(item.position));
        routeResults?.forEach(result => result.data?.path.forEach(point => bounds.extend(point)));
        // 40px 여백. 아래가 바텀시트로 가려지면 그만큼 아래 여백을 더해 보이는 영역 안에 모두 들어오게 합니다.
        // (fill 모드는 위쪽에 지도 버튼이 떠 있으므로 위 여백도 조금 더)
        map.fitBounds(bounds, { top: 40, right: 64, left: 40, bottom: 40 + insetRef.current });
        // 항목이 아주 가까이 모여 있으면 지나치게 확대되므로, 이동이 끝난 뒤(idle) 최대 16단계로 제한합니다.
        google.maps.event.addListenerOnce(map, 'idle', () => {
            if ((map.getZoom() ?? 0) > 16) map.setZoom(16);
        });
    }, [map, items, groups.size, routeResults]);

    // 날짜가 바뀌거나 좌표가 바뀐 경우에만 전체 보기로 맞춥니다.
    // (체크 표시 같은 다른 변경 때 사용자가 움직인 지도가 되돌아가지 않도록 좌표 문자열을 의존성으로 사용)
    const coordsKey = items.map(item => `${item.id}:${positionKey(item.position)}`).join('|');
    const fitVisibleItems = useEffectEvent(fitAll);
    useEffect(() => { fitVisibleItems(); }, [map, coordsKey, routeResults]);

    // 목록에서 카드(또는 번호·배지)를 누르면 해당 위치로 이동하고 정보창을 엽니다.
    const showFocusedItem = useEffectEvent(() => {
        if (!focusRequest || !map) return;
        const item = items.find(entry => entry.id === focusRequest.id);
        if (!item) return; // 좌표가 없거나 필터로 숨겨진 항목
        // 확대를 먼저 맞춘 뒤, 그 확대 수준 기준으로 바텀시트에 가리지 않는 위치로 이동합니다.
        if ((map.getZoom() ?? 0) < 15) map.setZoom(15);
        map.panTo(shiftForInset(map, item.position, insetRef.current));
        // 좁은 화면에서는 지도가 목록 위에 있어 화면 밖일 수 있으므로 지도까지 스크롤합니다.
        // (넓은 화면은 지도가 sticky 로 고정돼 항상 보이고, fill 모드는 페이지가 스크롤되지 않으므로 제외)
        // 판단 기준: 지도 아래쪽 1/3 이 화면 위로 가려졌거나, 지도 위쪽이 화면 아래로 벗어난 경우
        const region = regionRef.current;
        if (region && !fill) {
            const rect = region.getBoundingClientRect();
            if (rect.bottom < rect.height / 3 + 80 || rect.top > window.innerHeight - 80) {
                region.scrollIntoView({ block: 'start', behavior: 'smooth' });
            }
        }
    });
    useEffect(() => { showFocusedItem(); }, [focusRequest, map]);

    /** 브라우저 위치 권한으로 현재 위치 표시 */
    const locate = async () => {
        if (!map) {
            toast('이 환경에서는 위치를 사용할 수 없습니다.');
            return;
        }
        try {
            const point = await getCurrentPosition({ timeout: 12000 }, '이 환경에서는 위치를 사용할 수 없습니다.',
                '위치 접근이 허용되지 않았습니다. 브라우저 권한을 확인하세요.');
            setMyPosition(point);
            map.panTo(point);
            map.setZoom(14);
            toast('내 위치를 표시했습니다. 구글지도에서는 현재 위치로 길찾기합니다.');
        } catch (problem) {
            toast(errorMessage(problem));
        }
    };

    const infoItem = infoId ? items.find(item => item.id === infoId) : undefined;
    const infoGroup = infoItem ? groups.get(positionKey(infoItem.position)) : undefined;
    const openItem = (item: MapItem) => {
        onSelect(item.id);
        setInfoId(item.id);
    };
    const hiddenCandidates = candidates.filter(candidate => candidate.lat === null).length;

    // 지도 우측 하단. 휴대폰은 바텀시트 위로 올리되 지도 위쪽을 벗어나지 않게 제한합니다.
    const controls = !mapControlsHidden && (
        <div role="group" aria-label="지도 조작" className="absolute right-3 z-[2] flex flex-col gap-2" style={{ bottom: fill ? `min(${bottomInset + 12}px, max(28px, calc(100% - 148px)))` : 28 }}>
            {!searchPins && <button type="button" className={MAP_ICON_BUTTON} onClick={() => setFiltersOpen(true)} aria-label="지도 카테고리 필터" title="지도 카테고리 필터">
                <Layers className="size-[18px]" />
            </button>}
            <button type="button" className={MAP_ICON_BUTTON} onClick={fitAll} aria-label="일정 장소 모두 보기" title="일정 장소 모두 보기"><MapPinned className="size-[18px]" /></button>
            <button type="button" className={MAP_ICON_BUTTON} onClick={locate} aria-label="내 위치 표시" title="내 위치"><LocateFixed className="size-[18px]" /></button>
        </div>
    );


    return (
        <>
            {!fill && !desktop && (
                <div className="flex items-center justify-between px-4 py-[13px] max-phone:p-[11px]">
                    <strong className="text-xs max-phone:text-xs">오늘의 이동 포인트</strong>
                </div>
            )}
            {/* scroll-mt: 좁은 화면에서 위에 고정된 날짜 탭(약 85px)에 지도가 가려지지 않도록 스크롤 위치를 띄웁니다. */}
            <div ref={regionRef} role="region" aria-label="방문 순서와 후보가 표시된 지도" className={fill ? 'relative h-full' : desktop ? 'relative min-h-0 flex-1' : 'relative scroll-mt-[100px]'}>
                {controls}
                {searchPins && <p role="status" className="pointer-events-none absolute top-3 left-3 z-[2] rounded-lg border border-line bg-paper px-3 py-2 text-xs font-medium shadow-pop">
                    {items.length ? `지도 검색 결과 ${items.length}곳` : '지도에 표시할 검색 결과가 없습니다.'}
                </p>}
                <MapFilterDialog open={filtersOpen} onClose={() => setFiltersOpen(false)} categories={categories}
                    showCandidates={showCandidates} onShowCandidatesChange={setShowCandidates} hiddenCategories={hiddenCategories}
                    onToggleCategory={toggleCategory} onReset={resetFilters} />
                <Map
                    id={MAP_ID}
                    mapId={config.mapId} // 고급 마커(AdvancedMarker)를 쓰려면 Map ID 가 필요
                    // 첫 항목(일정 → 위치 있는 후보 순) 근처에서 시작하고, 곧바로 fitAll 이 전체가 보이게 맞춥니다.
                    defaultCenter={items[0]?.position ?? DEFAULT_MAP_CENTER}
                    defaultZoom={items[0] ? PLACE_MAP_ZOOM : DEFAULT_MAP_ZOOM}
                    {...BASE_MAP_OPTIONS}
                    fullscreenControl={!fill}
                    onClick={() => setInfoId(null)}
                    className={`${fill || desktop ? 'h-full' : MAP_HEIGHT}`}
                >
                    <RoutePolylines results={routeResults} color={routeColor} />
                    <MapClusters items={groupEntries} positionOf={mapItemGroupPosition}
                        countOf={([, group]) => group.length} render={([key, group]) => {
                        const active = group.find(member => member.id === selectedId);
                        const item = active ?? group[0];
                        const selected = !!active;
                        const open = () => openItem(item);
                        if (group.length > 1) {
                            return <AdvancedMarker key={key} position={item.position}
                                title={`같은 위치의 장소 ${group.length}개`}
                                onClick={open} anchorLeft="-50%" anchorTop="-50%" zIndex={selected ? 1000 : 550}>
                                <GroupedPin group={group} active={active} />
                            </AdvancedMarker>;
                        }
                        return item.type === 'stop' ? (
                            <AdvancedMarker
                                key={key}
                                position={item.position}
                                title={`${item.number}. ${item.stop.title}`}
                                onClick={open}
                                // anchorLeft/Top -50%: 원의 중심이 좌표에 오도록 (기본값은 아래쪽 가운데)
                                anchorLeft="-50%"
                                anchorTop="-50%"
                                // 선택된 핀을 맨 위에, 일정 핀은 후보 배지보다 위에
                                zIndex={selected ? 1000 : 500 - item.number}
                            >
                                <PlaceMarker icon={stopIconName(item.stop)} color={item.stop.iconColor} number={item.number} selected={selected} />
                            </AdvancedMarker>
                        ) : (
                            <AdvancedMarker
                                key={key}
                                position={item.position}
                                title={item.candidate.name}
                                onClick={open}
                                anchorLeft="-50%"
                                anchorTop="-50%"
                                zIndex={selected ? 1000 : 100}
                            >
                                <PlaceMarker icon={item.candidate.catalogIcon ?? item.candidate.category} color={item.candidate.iconColor} selected={selected} />
                            </AdvancedMarker>
                        );
                    }} />
                    {myPosition && (
                        <AdvancedMarker position={myPosition} title="내 위치" anchorLeft="-50%" anchorTop="-50%" zIndex={2000}>
                            <span className="block h-4 w-4 rounded-full border-[3px] border-white bg-[#267ac2] shadow-[0_0_0_4px_#267ac240]" />
                        </AdvancedMarker>
                    )}
                    {infoItem && (
                        // pixelOffset: 핀 위쪽에 정보창이 뜨도록 위로 18px
                        <InfoWindow
                            position={infoItem.position}
                            pixelOffset={[0, -18]}
                            // headerContent: 제목을 닫기(X) 버튼과 같은 줄에 둡니다. (없으면 X 줄이 비어 위쪽 공간이 생김)
                            headerContent={<InfoTitle item={infoItem} />}
                            onCloseClick={() => setInfoId(null)}
                            shouldFocus={false}
                        >
                            {infoGroup && infoGroup.length > 1 && <div className="mb-2 grid max-h-36 gap-1 overflow-y-auto border-b border-line pb-2" role="group" aria-label="같은 위치의 일정과 후보">
                                {infoGroup.map(item => <button key={item.id} type="button" aria-pressed={item.id === infoItem.id}
                                    onClick={() => openItem(item)} className="rounded-md px-2 py-1 text-left text-xs hover:bg-primary-soft aria-pressed:bg-primary-soft aria-pressed:font-bold aria-pressed:text-primary-ink">
                                    {item.type === 'stop' ? `${item.number}. ${item.stop.title}` : `후보 · ${item.candidate.name}`}
                                </button>)}
                            </div>}
                            <InfoContent item={infoItem} onStopDetail={onStopDetail} onCandidateDetail={onCandidateDetail} />
                        </InfoWindow>
                    )}
                </Map>
            </div>
            {!searchPins && <RoutePanel stops={stops} variant={variant} bottomInset={bottomInset} open={routePanelOpen && !mapControlsHidden}
                setOpen={onRoutePanelChange}
                routeColor={routeColor} setRouteColor={setRouteColor} route={route} />}
            {/* 범례: fill 모드는 바텀시트에 가려지므로 생략 */}
            {!searchPins && !fill && !desktop && (
                <div className="px-3.5 py-2.5 text-xs leading-relaxed text-muted max-phone:text-xs">
                    숫자는 방문 순서 · 같은 위치는 하나의 핀 · 핀 안의 아이콘은 장소 종류 · <StopIcon name="restaurant" className="icon" /> 식당 후보 · <StopIcon name="cafe" className="icon" /> 카페 후보 · 실제 경로는 버튼을 눌러 표시합니다.
                    {hiddenCandidates > 0 && ` 위치 없는 후보 ${hiddenCandidates}곳은 지도에 표시되지 않습니다.`}
                </div>
            )}
        </>
    );
}

/**
 * 아래쪽이 inset(px)만큼 가려진 지도에서, position 이 ‘보이는 영역’의 가운데에 오도록 할 지도 중심 좌표.
 * 지도 중심을 inset/2 픽셀만큼 남쪽(아래)으로 옮기면 position 은 그만큼 위로 올라가 보입니다.
 * 지도 투영(projection)이 아직 준비되지 않았거나 inset 이 0이면 원래 좌표를 그대로 돌려줍니다.
 */
function shiftForInset(map: google.maps.Map, position: google.maps.LatLngLiteral, inset: number): google.maps.LatLngLiteral {
    const projection = map.getProjection();
    const zoom = map.getZoom();
    if (!inset || !projection || zoom === undefined) return position;
    // fromLatLngToPoint: 위경도 → ‘세계 좌표’(확대 0 기준 픽셀). 확대 z 에서는 화면 픽셀 = 세계 좌표 × 2^z
    const point = projection.fromLatLngToPoint(position);
    if (!point) return position;
    const shifted = new google.maps.Point(point.x, point.y + inset / 2 / 2 ** zoom);
    return projection.fromPointToLatLng(shifted)?.toJSON() ?? position;
}


function GroupedPin({ group, active }: { group: MapItem[]; active?: MapItem }) {
    const preview = group.flatMap(item => item.type === 'stop' ? [item.number] : []).slice(0, 3);
    if (active?.type === 'stop' && !preview.includes(active.number)) preview[preview.length - 1] = active.number;
    const remaining = group.length - preview.length;
    return <span className={`map-group-pin ${active ? 'map-group-pin-selected' : ''}`}>
        {preview.length ? preview.map(number => (
            <span key={number} className={active?.type === 'stop' && active.number === number ? 'map-group-number-selected' : undefined}>{number}</span>
        )) : <StopIcon name="sightseeing" className="size-3.5" />}
        {remaining > 0 && <span>{preview.length ? '+' : ''}{remaining}</span>}
    </span>;
}

/** 정보창 제목 (닫기 버튼과 같은 줄에 표시) */
function InfoTitle({ item }: { item: MapItem }) {
    return (
        <strong className="map-info-title">
            {item.type === 'stop' ? (
                `${item.number}. ${item.stop.title}`
            ) : (
                // 후보도 지도 배지와 같은 사용자 색상과 대비를 사용합니다.
                <>
                    <span className="mr-1 inline-flex align-middle"><PlaceMarker icon={item.candidate.catalogIcon ?? item.candidate.category} color={item.candidate.iconColor} /></span>
                    {item.candidate.name}
                </>
            )}
        </strong>
    );
}

/** 정보창 본문: 한 줄 요약 + 링크·버튼 한 줄 */
function InfoContent({ item, onStopDetail, onCandidateDetail }: { item: MapItem; onStopDetail: (id: string) => void; onCandidateDetail?: (id: string) => void }) {
    if (item.type === 'stop') {
        const { stop } = item;
        return (
            <div className="map-info">

                {stop.arrival && <p>도착: {arrivalLabel(stop.arrival)}</p>}
                <div className="map-info-actions">
                    <ExternalLink href={gmaps(stopDestination(stop), true, stop.mode)}>길찾기</ExternalLink>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => onStopDetail(stop.id)}>
                        자세히
                    </button>
                </div>
            </div>
        );
    }
    const { candidate } = item;
    // 메뉴·예산을 " · " 로 이어 한 줄로 (둘 다 비어 있으면 줄 생략)
    const summary = [candidate.menu, candidate.budget].filter(Boolean).join(' · ');
    return (
        <div className="map-info">
            {summary && <p>{summary}</p>}
            <div className="map-info-actions">
                <ExternalLink href={gmaps(candidate.query, true)}>길찾기</ExternalLink>
                <ExternalLink href={gmaps(candidate.query, true, 'walking')}>도보</ExternalLink>
                {onCandidateDetail && <button type="button" className="btn btn-outline btn-sm" onClick={() => onCandidateDetail(candidate.id)}>
                    자세히
                </button>}
            </div>
        </div>
    );
}
