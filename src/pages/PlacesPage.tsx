import { currentLocation, usePlaceSearch } from '../hooks/usePlaceSearch';
import { useMemberAccount } from '../hooks/useMemberAccount';
import { useSavedPlaces } from '../hooks/useSavedPlaces';
import { stopPosition } from '../lib/itinerary';
import { distanceKilometers } from '../lib/coordinates';
import { CatalogPlaceDetail } from '../components/CatalogPlaceDetail';
import { PlaceMapLayout, usePlaceSheetLayout } from '../components/PlaceMapLayout';
import { CatalogRegionFilters } from '../components/CatalogRegionFilters';
import { CatalogRegionList } from '../components/CatalogRegionList';
import { useCatalogRegions } from '../hooks/useCatalogRegions';
import { ALL_CATALOG_REGIONS, groupCatalogPlaces, type CatalogRegionFilter } from '../lib/catalogRegions';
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
import { Bookmark, ChevronDown, ChevronRight, LocateFixed, MapPin, Radar, Search } from 'lucide-react';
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
const radiusLabel = (radius: number) => radius === 1000 ? '1km' : radius + 'm';
const placeResultPosition = ({ place }: PlaceResult) => place.lat === null || place.lng === null ? null : { lat: place.lat, lng: place.lng };

export function PlacesPage({ initialTripId, initialDayId }: { initialTripId?: string; initialDayId?: string }) {
    const ready = useMapsReady();
    const { regions } = useCatalogRegions();
    const isPhone = useMediaQuery(PHONE_QUERY);
    const compact = usePlaceSheetLayout();
    const { config, status: mapsStatus } = useMaps();
    const mapLoading = isMapsLoading(mapsStatus);
    const [viewport, setViewport] = useState<Bounds>();
    const map = useRef<google.maps.Map>(undefined);
    const [locating, setLocating] = useState(false);
    const [detailMessage, setDetailMessage] = useState<{ text: string; error?: boolean }>();
    const [keyword, setKeyword] = useState('');
    const [category, setCategory] = useState('');
    const [region, setRegion] = useState<CatalogRegionFilter>(ALL_CATALOG_REGIONS);
    const [radius, setRadius] = useState(500);
    const [mapFilter, setMapFilter] = useState<'region' | 'nearby'>();
    const [draftRegion, setDraftRegion] = useState(region);
    const [draftRadius, setDraftRadius] = useState(radius);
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
    const { places, initialized, nearbyArea, mode, searchedViewport, submittedKeyword, loading, status, error, setError, runSearch }
        = usePlaceSearch(map, viewport, ready || mapLoading, initialPosition, setActivePlaceId);
    const targetStops = days.find(day => day.id === targetDayId)?.stops ?? [];
    const pickedPosition = selected?.lat != null && selected.lng != null ? { lat: selected.lat, lng: selected.lng } : undefined;
    const nearestDistance = pickedPosition && targetStops.length
        ? Math.min(...targetStops.map(stop => distanceKilometers(pickedPosition, stopPosition(stop)))) : undefined;
    const field = 'place-field';
    const activeRegion = regions.find(item => item.key === region.region);
    const regionLabel = activeRegion?.areas.find(item => item.key === region.area)?.label
        ?? (region.area === 'other' ? '소지역 미지정' : activeRegion?.label)
        ?? (region.region === 'other' ? '미분류 지역' : '전체 지역');
    const viewportChanged = viewport && searchedViewport && (['north', 'south', 'east', 'west'] as const)
        .some(edge => Math.abs(viewport[edge] - searchedViewport[edge]) > 0.00001);
    const categoryFilters = <PlaceCategoryChips value={category} onChange={selectCategory}
        disabled={!memberAuthConfigured || !initialized} scroll />;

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
        void runSearch(!region.region && !keyword.trim() ? { mode: 'viewport' } : { mode: 'keyword' }, keyword, category, region);
    }

    function selectCategory(next: string) {
        if (next === category) return;
        setCategory(next);
        void runSearch(nearbyArea ? { mode: 'nearby', radius: nearbyArea.radius, center: nearbyArea }
            : { mode: mode === 'keyword' ? 'keyword' : 'viewport' }, submittedKeyword, next, region);
    }

    function selectRegion(next: CatalogRegionFilter) {
        void runSearch({ mode: next.region || submittedKeyword.trim() ? 'keyword' : 'viewport' }, submittedKeyword, category, next)
            .then(success => { if (success) setRegion(next); });
    }

    function searchNearby(nextRadius: number) {
        void runSearch({ mode: 'nearby', radius: nextRadius }, submittedKeyword, category, ALL_CATALOG_REGIONS)
            .then(success => {
                if (success) {
                    setRegion(ALL_CATALOG_REGIONS);
                    setRadius(nextRadius);
                }
            });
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


    const viewportSearch = <button type="button" className="btn min-h-11 rounded-full border-line bg-paper px-3 text-ink shadow-pop hover:bg-bg"
        disabled={!memberAuthConfigured || loading}
        onClick={() => void runSearch({ mode: 'viewport' }, submittedKeyword, category, region)}>
        <Search className="size-4" aria-hidden="true" />이 지역에서 검색
    </button>;
    const gpsButton = <button type="button" className="icon-btn size-11 shrink-0 border border-line bg-paper text-ink shadow-pop"
        aria-label="내 위치로 이동" title="내 위치로 이동" disabled={locating} onClick={locate}>
        <LocateFixed className="size-5" aria-hidden="true" />
    </button>;

    return (
        <div className="max-md:flex max-md:h-dvh max-md:flex-col max-md:overflow-hidden">
            <AppHeader>{initialTripId && <a href={`#/trip/${initialTripId}`} className="btn btn-outline">일정으로</a>}</AppHeader>
            <main className="mx-auto w-full max-w-[1520px] max-md:flex max-md:min-h-0 max-md:flex-1 max-md:flex-col md:px-6 md:py-5 lg:px-8">
                <div className="shrink-0 px-3 pt-3 md:px-0 md:pt-0">
                    <h1 className="sr-only md:not-sr-only md:mb-4 md:text-2xl md:font-bold">장소 탐색</h1>
                    {!memberAuthConfigured && <p role="alert">장소 데이터 연결 설정이 필요합니다.</p>}
                    <div className="mb-2 grid min-w-0 gap-2 md:mb-4 md:gap-3">
                        <form id="place-search" onSubmit={search} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                            <label className="relative min-w-0">
                                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
                                <input className={field + ' pl-9'} aria-label="장소 검색" placeholder={initialTripId ? '등록된 장소 이름 검색' : '장소 이름·현지어·주소'} value={keyword} onChange={event => setKeyword(event.target.value)} />
                            </label>

                            <button className="btn btn-primary shrink-0" disabled={!memberAuthConfigured || loading}>검색</button>
                        </form>
                        {!compact && categoryFilters}
                        {!compact && <div className="grid min-w-0 gap-2 border-t border-line pt-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                            <fieldset disabled={!memberAuthConfigured || !initialized || loading} className="min-w-0 max-w-xl">
                                <legend className="mb-1 text-xs font-semibold text-muted">지역별 검색</legend>
                                <CatalogRegionFilters value={region} onChange={selectRegion} />
                            </fieldset>
                            <div className="flex min-w-0 items-end gap-2">
                                <label className="grid min-w-0 flex-1 gap-1 text-xs font-semibold text-muted sm:flex-none">내 위치 반경
                                    <select className="place-field h-11 min-h-11 min-w-0" value={radius} onChange={event => setRadius(Number(event.target.value))}>
                                        {distances.map(value => <option key={value} value={value}>{radiusLabel(value)}</option>)}
                                    </select>
                                </label>
                                <button type="button" className="btn btn-outline h-11 min-h-11 shrink-0" disabled={!memberAuthConfigured || loading || locating}
                                    onClick={() => searchNearby(radius)}>
                                    <Radar className="size-4" aria-hidden="true" />내 주변 검색
                                </button>
                            </div>
                        </div>}
                    </div>
                    {error && <p role="alert" className="mb-3 rounded-lg border border-danger/20 bg-paper p-3 text-sm text-danger">{error}</p>}
                </div>

                <PlaceMapLayout label="장소 목록" mapActions={ready && <>
                    {viewportChanged && viewportSearch}
                    <div className="absolute right-0">{gpsButton}</div>
                </>} map={<>
                    {mapLoading && <LoadingSkeleton label="지도 불러오는 중" shape="map" className="h-full bg-bg p-3" />}
                    {!mapLoading && !ready && (
                        <div className="grid h-full min-h-28 place-items-center max-md:content-start max-md:pt-16 border-b border-line bg-bg px-4 text-center text-sm text-muted lg:border-r lg:border-b-0">
                            지도에 연결할 수 없습니다. 목록에서 장소를 찾을 수 있습니다.
                        </div>
                    )}
                    {ready && (
                        <div className="relative h-full min-w-0 overflow-hidden">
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
                            {!compact && <>
                                <div className="pointer-events-none absolute inset-x-2 top-3 flex justify-center [&>*]:pointer-events-auto">{viewportSearch}</div>
                                <div className="absolute right-3 top-3">{gpsButton}</div>
                            </>}
                        </div>
                    )}
                    {compact && <div className="pointer-events-none absolute inset-x-3 top-2 flex items-start gap-2">
                        <button type="button" aria-haspopup="dialog" className={`btn pointer-events-auto min-h-11 min-w-0 rounded-full px-3 shadow-pop ${region.region ? 'btn-soft' : 'btn-outline'}`}
                            disabled={!memberAuthConfigured || !initialized || loading} onClick={() => { setDraftRegion(region); setMapFilter('region'); }}>
                            <span className="truncate">{regionLabel}</span><ChevronDown className="size-4 shrink-0" aria-hidden="true" />
                        </button>
                        <button type="button" aria-haspopup="dialog" className={`btn pointer-events-auto min-h-11 shrink-0 rounded-full px-3 shadow-pop ${nearbyArea ? 'btn-soft' : 'btn-outline'}`}
                            disabled={!memberAuthConfigured || loading || locating} onClick={() => { setDraftRadius(radius); setMapFilter('nearby'); }}>
                            <Radar className="size-4" aria-hidden="true" />내 주변 · {radiusLabel(radius)}
                        </button>
                    </div>}
                </>} heading={
                        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-2">
                            <div>
                                <h2 className="font-semibold">{ready ? '지도에 보이는 장소' : '검색 결과'} {!loading && <span className="text-sm font-normal tabular-nums text-muted">{visible.length}</span>}</h2>
                                {status && !loading && <p role="status" className="mt-1 text-xs text-muted">{status}</p>}
                            </div>
                            {authenticated && <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={savedOnly} onChange={event => setSavedOnly(event.target.checked)} />저장한 장소만</label>}
                        </div>
                }>
                        {compact && <div className="border-b border-line px-3 py-2">{categoryFilters}</div>}
                        {authenticated && savedError && <p role="alert" className="px-4 py-2 text-sm text-danger">저장한 장소를 불러오지 못했습니다. <button type="button" className="underline" onClick={retry}>다시 불러오기</button></p>}
                        {!loading && places.length >= CATALOG_SEARCH_LIMIT && <p role="status" className="shrink-0 border-b border-line bg-primary-soft px-4 py-2 text-xs text-primary-ink">
                            검색 한도인 {CATALOG_SEARCH_LIMIT}곳까지 불러왔습니다. 검색 조건을 좁히거나 지도를 확대하고 ‘이 지역에서 검색’을 눌러 더 좁은 범위를 확인하세요.
                        </p>}
                        <div id="explorer-results" className="min-w-0">
                            {loading ? <LoadingSkeleton label="장소 검색 중" count={5} className="p-2" /> : (
                            <CatalogRegionList groups={groups} className="min-w-0"
                                renderPlace={place => <li key={place.id} className={`flex items-center border-l-2 ${activePlaceId === place.id ? 'border-primary bg-primary-soft' : 'border-transparent'}`}>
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
                </PlaceMapLayout>
            </main>
            <Modal open={compact && Boolean(mapFilter)} onClose={() => setMapFilter(undefined)} labelledBy="place-map-filter-title">
                <ModalHead id="place-map-filter-title" title={mapFilter === 'region' ? '지역별 검색' : '내 주변 검색'} onClose={() => setMapFilter(undefined)} />
                <form className="grid gap-4 p-4" onSubmit={event => {
                    event.preventDefault();
                    setMapFilter(undefined);
                    if (mapFilter === 'region') selectRegion(draftRegion);
                    if (mapFilter === 'nearby') searchNearby(draftRadius);
                }}>
                    {mapFilter === 'region' ? <CatalogRegionFilters value={draftRegion} onChange={setDraftRegion} />
                        : <label className="place-field-label">내 위치 반경
                            <select className={field} value={draftRadius} onChange={event => setDraftRadius(Number(event.target.value))}>
                                {distances.map(value => <option key={value} value={value}>{radiusLabel(value)}</option>)}
                            </select>
                        </label>}
                    <button type="submit" className="btn btn-primary min-h-11 justify-self-end" disabled={loading}>검색</button>
                </form>
            </Modal>
            <Modal open={Boolean(selected)} onClose={() => setSelected(undefined)} labelledBy="catalog-place-title">
                {selected && <>
                    <ModalHead id="catalog-place-title" title={selected.name}
                        onClose={() => setSelected(undefined)}
                        icon={<PlaceCategoryIcon {...catalogPlaceMarker(selected)} />}
                        subtitle={[placeCategoryLabel(selected.category), selected.local_name].filter(Boolean).join(' · ')} />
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
                            <button className="btn btn-primary min-h-10 sm:col-span-2" disabled={selected.lat === null}>일정에 담기</button>
                            {selected.lat === null && <p className="text-sm text-muted sm:col-span-2">좌표 등록 후 일정에 담을 수 있습니다.</p>}
                        </form> : <p className="text-sm text-muted">여행 목록에서 날짜를 만든 뒤 일정을 담을 수 있습니다.</p>}
                        {detailMessage && <p role={detailMessage.error ? 'alert' : 'status'} className={detailMessage.error ? 'text-danger' : 'text-primary-ink'}>{detailMessage.text}</p>}
                    </div>
                </>}
            </Modal>
        </div>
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
            fillColor: '#5b5bd6', fillOpacity: 0.1, strokeColor: '#5b5bd6', strokeOpacity: 0.7, strokeWeight: 1, clickable: false,
        });
        const bounds = circle.getBounds();
        if (bounds) map.fitBounds(bounds, 32);
        return () => circle.setMap(null);
    }, [map, area]);
    return null;
}
