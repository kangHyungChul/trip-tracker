import { currentLocation, usePlaceSearch } from '../hooks/usePlaceSearch';
import { useMemberAccount } from '../hooks/useMemberAccount';
import { useSavedPlaces } from '../hooks/useSavedPlaces';
import { stopPosition } from '../lib/itinerary';
import { distanceKilometers } from '../lib/coordinates';
import { CatalogPlaceDetail } from '../components/CatalogPlaceDetail';
import { CatalogRegionFilters } from '../components/CatalogRegionFilters';
import { CatalogRegionList } from '../components/CatalogRegionList';
import { useCatalogRegions } from '../hooks/useCatalogRegions';
import { groupCatalogPlaces, type CatalogRegionFilter } from '../lib/catalogRegions';
import { PlaceCategoryChips } from '../components/PlaceCategoryChips';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AdvancedMarker, Map, useMap, type MapCameraChangedEvent, type MapEvent } from '@vis.gl/react-google-maps';
import { AppHeader } from '../components/AppHeader';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { Modal, ModalHead } from '../components/Modal';
import { PlaceCategoryIcon } from '../components/PlaceCategoryIcon';
import { CatalogMapPin } from '../components/CatalogMapPin';
import { MapClusters } from '../components/MapClusters';
import { focusMapPoint } from '../lib/mapCamera';
import { MAP_DETAIL_ZOOM } from '../lib/mapClusters';
import { Bookmark, ChevronDown, ChevronRight, LocateFixed, MapPin, Search } from 'lucide-react';
import { isMapsLoading, useMaps, useMapsReady } from '../hooks/useMaps';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { errorMessage } from '../lib/errors';
import { BASE_MAP_OPTIONS, DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM, PLACE_MAP_ZOOM } from '../lib/googleMaps';
import { memberAuthConfigured } from '../lib/memberAuth';
import { addCatalogPlaceToTrip, CATALOG_SEARCH_LIMIT, catalogPlaceMarker, type CatalogPlace, type PlaceResult, type SearchArea } from '../lib/placeCatalog';
import { placeCategoryLabel } from '../lib/placeCategories';
import { onSyncEvent, syncAll } from '../lib/sync';
import { readMeta } from '../lib/syncMetadata';
import { readAllTrips, tripPermission } from '../lib/tripStore';
import { lastDayKey, writeItem } from '../lib/storage';

type Bounds = Extract<SearchArea, { south: number }>;
const distances = [100, 300, 500, 1000];
const placeResultPosition = ({ place }: PlaceResult) => place.lat === null || place.lng === null ? null : { lat: place.lat, lng: place.lng };

export function PlacesPage({ initialTripId, initialDayId }: { initialTripId?: string; initialDayId?: string }) {
    const ready = useMapsReady();
    const { regions } = useCatalogRegions();
    const isPhone = useMediaQuery(PHONE_QUERY);
    const { config, status: mapsStatus } = useMaps();
    const mapLoading = isMapsLoading(mapsStatus);
    const [listExpanded, setListExpanded] = useState(false);
    const [viewport, setViewport] = useState<Bounds>();
    const map = useRef<google.maps.Map>(undefined);
    const [locating, setLocating] = useState(false);
    const [detailMessage, setDetailMessage] = useState<{ text: string; error?: boolean }>();
    const [keyword, setKeyword] = useState('');
    const [category, setCategory] = useState('');
    const [region, setRegion] = useState<CatalogRegionFilter>({ region: '', area: '' });
    const [radius, setRadius] = useState(500);
    const [selected, setSelected] = useState<CatalogPlace>();
    const [activePlaceId, setActivePlaceId] = useState<string>();
    const { user } = useMemberAccount();
    const authenticated = Boolean(user);
    const { saved, saving, savedError, retry, toggle } = useSavedPlaces(user?.id);
    const [savedOnly, setSavedOnly] = useState(false);
    const [trips, setTrips] = useState(readAvailableTrips);
    useEffect(() => {
        if (!authenticated) return;
        let active = true;
        const refresh = () => { if (active) setTrips(readAvailableTrips()); };
        const unsubscribe = onSyncEvent(event => { if (event.type === 'remote' || event.type === 'access-blocked' || event.type === 'permission') refresh(); });
        void syncAll().then(refresh, refresh);
        return () => { active = false; unsubscribe(); };
    }, [authenticated]);
    const [tripId, setTripId] = useState(trips.find(trip => trip.id === initialTripId && trip.days.length)?.id ?? trips.find(trip => trip.days.length)?.id ?? '');
    const [dayId, setDayId] = useState(() => trips.find(trip => trip.id === initialTripId)?.days.some(day => day.id === initialDayId) ? initialDayId ?? '' : '');
    const targetTrip = trips.find(trip => trip.id === tripId && trip.days.length)
        ?? trips.find(trip => trip.id === initialTripId && trip.days.length) ?? trips.find(trip => trip.days.length);
    const targetTripId = targetTrip?.id ?? '';
    const days = targetTrip?.days ?? [];
    const targetDayId = days.find(day => day.id === dayId)?.id ?? days[0]?.id ?? '';
    const fixedDay = initialTripId === targetTripId && initialDayId ? days.find(day => day.id === initialDayId) : undefined;
    const originTrip = trips.find(trip => trip.id === initialTripId);
    const initialStop = originTrip?.days.find(day => day.id === initialDayId)?.stops[0]
        ?? originTrip?.days.find(day => day.stops.length)?.stops[0];
    const initialPosition = initialStop && stopPosition(initialStop);
    const { places, initialized, nearbyArea, mode, submittedKeyword, loading, status, error, setError, runSearch }
        = usePlaceSearch(map, viewport, ready || mapLoading, initialPosition, setActivePlaceId);
    const targetStops = days.find(day => day.id === targetDayId)?.stops ?? [];
    const pickedPosition = selected?.lat != null && selected.lng != null ? { lat: selected.lat, lng: selected.lng } : undefined;
    const nearestDistance = pickedPosition && targetStops.length
        ? Math.min(...targetStops.map(stop => distanceKilometers(pickedPosition, stopPosition(stop)))) : undefined;
    const field = 'place-field';
    const chosenRegion = regions.find(item => item.key === region.region);
    const chosenArea = chosenRegion?.areas.find(item => item.key === region.area);
    const regionLabel = region.region === 'other' ? '미분류 지역' : chosenArea?.label ?? chosenRegion?.label ?? '지역';

    const visible = useMemo(() => {
        const filtered = authenticated && savedOnly ? places.filter(result => saved.includes(result.place.id)) : places;
        return ready ? filtered.filter(({ place }) => viewport && isPlaceInViewport(place, viewport)) : filtered;
    }, [authenticated, savedOnly, places, saved, ready, viewport]);
    const groups = groupCatalogPlaces(visible.map(({ place, distance_m }) => ({ ...place, distance_m })), regions);

    function updateViewport(event: MapEvent) {
        const next = event.map.getBounds()?.toJSON();
        if (next) setViewport(next);
    }

    async function locate() {
        setError('');
        setLocating(true);
        try {
            const point = await currentLocation();
            map.current?.panTo(point);
            map.current?.setZoom(16);
        } catch (problem) {
            setError(errorMessage(problem, '기기의 위치 권한을 확인해 주세요.'));
        } finally {
            setLocating(false);
        }
    }

    function search(event: FormEvent) {
        event.preventDefault();
        const fromMap = (event.nativeEvent as SubmitEvent).submitter?.hasAttribute('data-viewport-search');
        void runSearch(fromMap || (!region.region && !keyword.trim()) ? { mode: 'viewport' } : { mode: 'keyword' }, keyword, category, region);
    }

    function selectCategory(next: string) {
        if (next === category) return;
        setCategory(next);
        void runSearch(nearbyArea ? { mode: 'nearby', radius: nearbyArea.radius, center: nearbyArea }
            : { mode: mode === 'keyword' ? 'keyword' : 'viewport' }, submittedKeyword, next, region);
    }

    function selectRegion(next: CatalogRegionFilter) {
        setRegion(next);
        void runSearch(nearbyArea ? { mode: 'nearby', radius: nearbyArea.radius, center: nearbyArea }
            : { mode: next.region || submittedKeyword.trim() ? 'keyword' : 'viewport' }, submittedKeyword, category, next);
    }

    function openDetails(place: CatalogPlace) {
        setActivePlaceId(place.id);
        setDetailMessage(undefined);
        setSelected(place);
    }


    async function toggleSaved(place: CatalogPlace) {
        setDetailMessage(undefined);
        try {
            await toggle(place.id);
        } catch (problem) {
            setDetailMessage({ text: errorMessage(problem, '장소를 저장하지 못했습니다.'), error: true });
        }
    }

    function addSelected(event: FormEvent) {
        event.preventDefault();
        if (!selected || !targetTripId) return;
        try {
            addCatalogPlaceToTrip(selected, targetTripId, targetDayId);
            writeItem(lastDayKey(targetTripId), targetDayId);
            setDetailMessage({ text: selected.name + '을(를) 일정에 담았습니다.' });
        } catch (problem) {
            setDetailMessage({ text: errorMessage(problem, '일정에 담지 못했습니다.'), error: true });
        }
    }


    return (
        <>
            <AppHeader>{initialTripId && <a href={`#/trip/${initialTripId}`} className="btn btn-soft">일정으로</a>}</AppHeader>
            <main className="mx-auto max-w-[1520px] px-4 py-5 sm:px-6 lg:px-8">
                <h1 className="mb-3 text-xl font-semibold tracking-tight sm:text-2xl">장소 탐색</h1>
                {!memberAuthConfigured && <p role="alert">장소 데이터 연결 설정이 필요합니다.</p>}
                <div className="mb-3 grid min-w-0 gap-2 rounded-xl border border-line bg-paper p-3 sm:p-4">
                    <form id="place-search" onSubmit={search} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                        <label className="relative min-w-0">
                            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                            <input className={field + ' pl-9'} aria-label="장소 검색" placeholder={initialTripId ? '등록된 장소 이름 검색' : '장소 이름·현지어·주소'} value={keyword} onChange={event => setKeyword(event.target.value)} />
                        </label>

                        <button className="btn btn-primary min-h-11 shrink-0" disabled={!memberAuthConfigured || loading}>검색</button>
                    </form>
                    <PlaceCategoryChips value={category} onChange={selectCategory} disabled={!memberAuthConfigured || !initialized} scroll />
                    <div className="flex min-w-0 flex-wrap items-start gap-2">
                        <details className="group min-w-0 max-w-full open:basis-full">
                            <summary className="btn btn-outline min-h-11 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                                <span className="truncate">{regionLabel}</span><ChevronDown className="size-4 shrink-0" aria-hidden="true" />
                            </summary>
                            <fieldset aria-label="지역" disabled={!memberAuthConfigured || !initialized || loading} className="mt-2 min-w-0 w-full max-w-md">
                                <CatalogRegionFilters value={region} onChange={selectRegion} />
                            </fieldset>
                        </details>
                        <details className="group min-w-0 max-w-full open:basis-full">
                            <summary className="btn btn-outline min-h-11 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                                <LocateFixed className="size-4 shrink-0" aria-hidden="true" />{nearbyArea ? `내 주변 · ${nearbyArea.radius === 1000 ? '1km' : nearbyArea.radius + 'm'}` : '내 주변'}<ChevronDown className="size-4 shrink-0" aria-hidden="true" />
                            </summary>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                                <label className="inline-flex items-center gap-2 text-sm font-medium">
                                    내 위치 반경
                                    <select className="rounded-lg border border-line bg-paper px-2 py-1 text-sm" value={radius} onChange={event => setRadius(Number(event.target.value))}>
                                        {distances.map(value => <option key={value} value={value}>{value === 1000 ? '1km' : value + 'm'}</option>)}
                                    </select>
                                </label>
                                <button type="button" className="btn btn-outline" disabled={!memberAuthConfigured || loading || locating} onClick={() => void runSearch({ mode: 'nearby', radius }, keyword, category, region)}>
                                    <LocateFixed className="size-4" aria-hidden="true" />내 주변 검색
                                </button>
                            </div>
                        </details>
                    </div>
                </div>
                {error && <p role="alert" className="mb-3 rounded-lg border border-danger/20 bg-paper p-3 text-sm text-danger">{error}</p>}

                <div className="grid min-w-0 overflow-hidden rounded-2xl border border-line bg-paper lg:h-[clamp(30rem,72dvh,48rem)] lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.58fr)]">
                    {mapLoading && <LoadingSkeleton label="지도 불러오는 중" shape="map" className="h-[39dvh] min-h-56 bg-bg p-3 lg:h-full" />}
                    {!mapLoading && !ready && (
                        <div className="grid min-h-28 place-items-center border-b border-line bg-bg px-4 text-center text-sm text-muted lg:border-r lg:border-b-0">
                            지도에 연결할 수 없습니다. 목록에서 장소를 찾을 수 있습니다.
                        </div>
                    )}
                    {ready && (
                        <div className="relative h-[39dvh] min-h-56 min-w-0 overflow-hidden lg:h-full">
                            <Map mapId={config.mapId} defaultZoom={initialPosition ? PLACE_MAP_ZOOM : DEFAULT_MAP_ZOOM}
                                defaultCenter={initialPosition ?? DEFAULT_MAP_CENTER} {...BASE_MAP_OPTIONS} fullscreenControl={!isPhone}
                                onBoundsChanged={(event: MapCameraChangedEvent) => { map.current = event.map; }}
                                onIdle={updateViewport}>
                                <NearbyCircle area={nearbyArea} />
                                <MapClusters items={visible} positionOf={placeResultPosition} render={({ place }) => {
                                    if (place.lat === null || place.lng === null) return null;
                                    const active = activePlaceId === place.id;
                                    return (
                                        <AdvancedMarker key={place.id} position={{ lat: place.lat, lng: place.lng }} title={place.name}
                                            zIndex={active ? 1000 : undefined} onClick={() => openDetails(place)}>
                                            <CatalogMapPin {...catalogPlaceMarker(place)} active={active} />
                                        </AdvancedMarker>
                                    );
                                }} />
                            </Map>
                            <div className="pointer-events-none absolute inset-x-2 bottom-9 flex flex-wrap items-center justify-center gap-2">
                                <button form="place-search" type="submit" data-viewport-search className="btn btn-primary pointer-events-auto min-h-10 rounded-full shadow-sm" disabled={!memberAuthConfigured || loading}>
                                    <Search className="size-4" aria-hidden="true" />이 지역에서 검색
                                </button>
                                <button type="button" className="btn btn-outline pointer-events-auto min-h-10 rounded-full bg-paper shadow-sm"
                                    aria-label="내 위치로 이동" title="내 위치로 이동" disabled={locating} onClick={locate}>
                                    <LocateFixed className="size-4" aria-hidden="true" />내 위치로 이동
                                </button>
                            </div>
                        </div>
                    )}
                    <section className="flex min-h-0 min-w-0 flex-col border-t border-line lg:col-end-3 lg:border-t-0 lg:border-l" aria-label="장소 목록">
                        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-2">
                            <div>
                                <h2 className="font-semibold">{ready ? '지도에 보이는 장소' : '검색 결과'} {!loading && <span className="text-sm font-normal tabular-nums text-muted">{visible.length}</span>}</h2>
                                {status && !loading && <p role="status" className="mt-1 text-xs text-muted">{status}</p>}
                            </div>
                            {ready && <button type="button" aria-expanded={listExpanded} aria-controls="explorer-results" className="btn btn-text min-h-11 lg:hidden" onClick={() => setListExpanded(value => !value)}>{listExpanded ? '목록 줄이기' : '목록 펼치기'}</button>}
                            {authenticated && <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={savedOnly} onChange={event => setSavedOnly(event.target.checked)} />저장한 장소만</label>}
                        </div>
                        {authenticated && savedError && <p role="alert" className="px-4 py-2 text-sm text-danger">저장한 장소를 불러오지 못했습니다. <button type="button" className="underline" onClick={retry}>다시 불러오기</button></p>}
                        {!loading && places.length >= CATALOG_SEARCH_LIMIT && <p role="status" className="shrink-0 border-b border-line bg-light px-4 py-2 text-xs text-accent-ink">
                            검색 한도인 {CATALOG_SEARCH_LIMIT}곳까지 불러왔습니다. 검색 조건을 좁히거나 지도를 확대하고 ‘이 지역에서 검색’을 눌러 더 좁은 범위를 확인하세요.
                        </p>}
                        <div id="explorer-results" className={`min-h-0 min-w-0 lg:flex-1 lg:overflow-y-auto ${ready && !listExpanded ? 'max-h-56 overflow-y-auto lg:max-h-none' : ''}`}>
                            {loading ? <LoadingSkeleton label="장소 검색 중" count={5} className="p-2" /> : (
                            <CatalogRegionList groups={groups} className="min-w-0"
                                renderPlace={place => <li key={place.id} className={`flex items-center border-l-2 ${activePlaceId === place.id ? 'border-green bg-light' : 'border-transparent'}`}>
                                    <button type="button" aria-pressed={activePlaceId === place.id}
                                        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left hover:bg-bg"
                                        onClick={() => {
                                            if (!ready) { openDetails(place); return; }
                                            setActivePlaceId(place.id);
                                            if (map.current && place.lat !== null && place.lng !== null) {
                                                focusMapPoint(map.current, { lat: place.lat, lng: place.lng }, MAP_DETAIL_ZOOM);
                                            }
                                        }}>
                                        <PlaceCategoryIcon {...catalogPlaceMarker(place)} />
                                        <span className="min-w-0">
                                            <span className="block break-words font-semibold">{place.name}</span>
                                            <span className="block text-sm text-muted">{placeCategoryLabel(place.category)}{place.distance_m !== null && ' · ' + Math.round(place.distance_m) + 'm'}{saved.includes(place.id) && authenticated && ' · 저장됨'}</span>
                                        </span>
                                    </button>
                                    {ready && (
                                        <button type="button" aria-haspopup="dialog" aria-label={place.name + ' 상세 보기'} title="상세 보기"
                                            className="mr-2 grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-bg hover:text-ink"
                                            onClick={() => openDetails(place)}>
                                            <ChevronRight className="size-5" aria-hidden="true" />
                                        </button>
                                    )}
                                </li>} />)}
                            {!visible.length && !loading && !error && !(savedOnly && savedError) && (
                                <div className="grid justify-items-center gap-2 px-6 py-10 text-center text-sm text-muted">
                                    <MapPin className="size-6" aria-hidden="true" />
                                    <p className="font-medium text-ink">{ready ? '지도에 표시된 장소가 없습니다.' : '검색 결과가 없습니다.'}</p>
                                    {ready && <p>지도를 이동한 뒤 ‘이 지역에서 검색’을 누르거나 검색 조건을 바꿔 보세요.</p>}
                                </div>
                            )}
                        </div>
                    </section>
                </div>
            </main>
            <Modal open={Boolean(selected)} onClose={() => setSelected(undefined)} labelledBy="catalog-place-title">
                {selected && <>
                    <ModalHead id="catalog-place-title" title={selected.name}
                        onClose={() => setSelected(undefined)}
                        subtitle={<span className="flex items-center gap-2"><PlaceCategoryIcon {...catalogPlaceMarker(selected)} />{placeCategoryLabel(selected.category)}{selected.local_name && ' · ' + selected.local_name}</span>} />
                    <div className="grid min-w-0 gap-4 p-4 sm:gap-5 sm:p-6">
                        <CatalogPlaceDetail place={selected} actions={authenticated && <button type="button" className="btn btn-outline"
                            disabled={saving} onClick={() => void toggleSaved(selected)}><Bookmark className="size-4" aria-hidden="true" />{saved.includes(selected.id) ? '저장 취소' : '장소 저장'}</button>} />
                        {days.length > 0 ? <form className="grid min-w-0 gap-2 rounded-xl border border-line bg-bg/50 p-3 sm:grid-cols-2" onSubmit={addSelected}>
                            {fixedDay ? <p className="text-sm text-muted sm:col-span-2">{targetTrip?.title} · {fixedDay.title}</p> : <>
                            <label className="grid gap-1 text-sm">여행
                                <select className={field + ' min-w-0 max-w-full'} value={targetTripId} onChange={event => { setTripId(event.target.value); setDayId(''); }}>
                                    {trips.filter(trip => trip.days.length).map(trip => <option key={trip.id} value={trip.id}>{trip.title}</option>)}
                                </select>
                            </label>
                            <label className="grid gap-1 text-sm">날짜
                                <select className={field + ' min-w-0 max-w-full'} value={targetDayId} onChange={event => setDayId(event.target.value)}>
                                    {days.map((day, index) => <option key={day.id} value={day.id}>{index + 1}일차 {day.date} {day.title}</option>)}
                                </select>
                            </label>
                            </>}
                            {nearestDistance !== undefined && nearestDistance >= 80 && <p className="rounded-lg bg-bg p-2 text-sm text-muted sm:col-span-2">이 날짜의 일정과 직선거리로 약 {Math.round(nearestDistance)}km 떨어져 있습니다.</p>}
                            <button className="btn btn-primary min-h-11 sm:col-span-2" disabled={selected.lat === null}>일정에 담기</button>
                            {selected.lat === null && <p className="text-sm text-muted sm:col-span-2">좌표 등록 후 일정에 담을 수 있습니다.</p>}
                        </form> : <p className="text-sm text-muted">여행 목록에서 날짜를 만든 뒤 일정을 담을 수 있습니다.</p>}
                        {detailMessage && <p role={detailMessage.error ? 'alert' : 'status'} className={detailMessage.error ? 'text-danger' : 'text-accent-ink'}>{detailMessage.text}</p>}
                    </div>
                </>}
            </Modal>
        </>
    );
}

function readAvailableTrips() {
    return readAllTrips().flatMap(item => item.status === 'ok' && tripPermission(item.id) !== 'viewer' && !readMeta(item.id)?.accessBlocked ? [item.trip] : []);
}

function isPlaceInViewport(place: CatalogPlace, { south, north, west, east }: Bounds) {
    const { lat, lng } = place;
    if (lat === null || lng === null || lat < south || lat > north) return false;
    return west <= east ? lng >= west && lng <= east : lng >= west || lng <= east;
}

function NearbyCircle({ area }: { area?: { lat: number; lng: number; radius: number } }) {
    const map = useMap();
    useEffect(() => {
        if (!map || !area) return;
        const circle = new google.maps.Circle({
            map, center: { lat: area.lat, lng: area.lng }, radius: area.radius,
            fillColor: '#07808b', fillOpacity: 0.12, strokeColor: '#07808b', strokeOpacity: 0.7, strokeWeight: 1, clickable: false,
        });
        const bounds = circle.getBounds();
        if (bounds) map.fitBounds(bounds, 32);
        return () => circle.setMap(null);
    }, [map, area]);
    return null;
}
