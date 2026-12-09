import { useCatalogCategories } from '../hooks/useCatalogCategories';
import { usePlaceSearch } from '../hooks/usePlaceSearch';
import { closeUrlPanel, isRegion, isStringList, NO_FILTERS, useUrlJson, useUrlText } from '../hooks/useHashRoute';
import { fetchTripCatalogPlaces } from '../lib/tripCatalog';
import { useMyLocation } from '../hooks/useMyLocation';
import { useTripTarget } from '../hooks/useTripTarget';
import { NearbyCircle } from '../components/NearbyCircle';
import { PlaceDetail, PlaceDetailHeading } from '../components/PlaceDetail';
import { NewPlaceReportDialog } from '../components/PlaceReportForm';
import type { SheetSnap } from '../components/BottomSheet';
import { PlaceMapFilterDialog } from '../components/PlaceMapFilterDialog';
import { CatalogRegionFilters } from '../components/CatalogRegionFilters';
import { useMemberAccount } from '../hooks/useMemberAccount';
import { isAdminRole } from '../lib/memberRole';
import { useSavedPlaces } from '../hooks/useSavedPlaces';
import { PlaceMapLayout, usePlaceSheetLayout } from '../components/PlaceMapLayout';
import { CatalogRegionList } from '../components/CatalogRegionList';
import { useCatalogRegions } from '../hooks/useCatalogRegions';
import { ALL_CATALOG_REGIONS, groupCatalogPlaces, matchesCatalogRegion, type CatalogRegionFilter } from '../lib/catalogRegions';
import { PlaceCategoryChips } from '../components/PlaceCategoryChips';
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AdvancedMarker, Map, type MapCameraChangedEvent, type MapEvent } from '@vis.gl/react-google-maps';
import { AppHeader } from '../components/AppHeader';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PlaceCategoryIcon } from '../components/PlaceCategoryIcon';
import { PlaceMarker } from '../components/PlaceMarker';
import { MyLocationMarker } from '../components/MyLocationMarker';
import { MapClusters } from '../components/MapClusters';
import { focusMapPoint } from '../lib/mapCamera';
import { Bookmark, LocateFixed, MapPin, Radar, Search } from 'lucide-react';
import { isMapsLoading, useMaps, useMapsReady } from '../hooks/useMaps';
import { errorMessage } from '../lib/errors';
import { BASE_MAP_OPTIONS, DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM, PLACE_MAP_ZOOM } from '../lib/googleMaps';
import { memberAuthConfigured } from '../lib/memberAuth';
import { CATALOG_SEARCH_LIMIT, catalogPlaceMarker, radiusLabel, type CatalogPlace, type PlaceResult, type SearchArea } from '../lib/placeCatalog';
import { matchesPlaceSearch, placeSearchKeyword } from '../lib/placeSearchText';
import { categoryMatches, placeCategoryLabel } from '../lib/placeCategories';
import type { LatLng } from '../lib/coordinates';

type Bounds = Extract<SearchArea, { south: number }>;
const placeResultPosition = ({ place }: PlaceResult) => place.lat === null || place.lng === null ? null : { lat: place.lat, lng: place.lng };

export function PlacesPage({ initialTripId, initialDayId }: { initialTripId?: string; initialDayId?: string }) {
    const ready = useMapsReady();
    const { regions } = useCatalogRegions();
    const compact = usePlaceSheetLayout();
    const { config, status: mapsStatus } = useMaps();
    const mapLoading = isMapsLoading(mapsStatus);
    const [viewport, setViewport] = useState<Bounds>();
    const map = useRef<google.maps.Map>(undefined);
    const myLocation = useMyLocation();
    const locating = myLocation.locating;
    const [keyword, setKeyword] = useUrlText('q', '', true);
    const [category, setCategory] = useUrlJson<string[]>('categories', NO_FILTERS, isStringList, true);
    const [region, setRegion] = useUrlJson<CatalogRegionFilter>('region', ALL_CATALOG_REGIONS, isRegion, true);
    const [radius, setRadius] = useState(500);
    const [nearbyOpen, setNearbyOpen] = useState(false);
    const [reportOpen, setReportOpen] = useState(false);
    useEffect(() => {
        const clear = () => { setNearbyOpen(false); setReportOpen(false); };
        window.addEventListener('trip-history-navigation', clear);
        return () => window.removeEventListener('trip-history-navigation', clear);
    }, []);
    const [reportBias, setReportBias] = useState<LatLng>();
    const keywordTimer = useRef<number>(undefined);
    const [placeId, setPlaceId] = useUrlText('place');
    const [selectedPlace, setSelected] = useState<CatalogPlace>();
    const selected = selectedPlace?.id === placeId ? selectedPlace : undefined;
    const [snap, setSnap] = useState<SheetSnap>('half');
    const [bottomInset, setBottomInset] = useState(0);
    const [cameraRequest, setCameraRequest] = useState<{ place: CatalogPlace }>();
    const listRef = useRef<HTMLDivElement>(null);
    const dockRef = useRef<HTMLElement>(null);
    const closeRef = useRef<HTMLButtonElement>(null);
    const previousList = useRef<{ top: number; opener: HTMLElement | null }>(null);
    const [activePlaceId, setActivePlaceId] = useState<string>();
    const { user, role } = useMemberAccount();
    const authenticated = Boolean(user);
    const [savedOnly, setSavedOnly] = useUrlJson('saved', false, value => value === true);
    const [savedKeyword, setSavedKeyword] = useUrlText('savedQ', '', true);
    const [savedRegion, setSavedRegion] = useUrlJson('savedRegion', ALL_CATALOG_REGIONS, isRegion, true);
    const { saved, saving, savedError, savedLoading, savedDetails, retry, toggle } = useSavedPlaces(user?.id, savedOnly);
    const target = useTripTarget({ authenticated, initialTripId, initialDayId });
    const initialPosition = target.initialPosition;
    const { places, initialized, nearbyArea, mode, searchedViewport, loading, error, setError, runSearch }
        = usePlaceSearch(map, viewport, ready || mapLoading, initialPosition, id => {
            setActivePlaceId(id);
            setCameraRequest(undefined);
        });
    const field = 'place-field';
    useEffect(() => {
        if (!placeId || selected || !memberAuthConfigured) return;
        let active = true;
        void fetchTripCatalogPlaces([[placeId], []]).then(([place]) => {
            if (!active || !place) return;
            setSelected(place);
            setActivePlaceId(place.id);
            setCameraRequest({ place });
        }, () => {});
        return () => { active = false; };
    }, [placeId, selected]);
    const viewportChanged = viewport && searchedViewport && (['north', 'south', 'east', 'west'] as const)
        .some(edge => Math.abs(viewport[edge] - searchedViewport[edge]) > 0.00001);
    const categoryFilters = <PlaceCategoryChips value={category} onChange={selectCategory}
        disabled={!memberAuthConfigured || !initialized} scroll />;

    const categoryGroups = useCatalogCategories();
    const visible = useMemo(() => {
        if (savedOnly) return savedDetails.filter(place => categoryMatches(place.category, category, categoryGroups)
            && matchesCatalogRegion(place, savedRegion, regions)
            && matchesPlaceSearch(placeSearchKeyword(savedKeyword), [place.name, place.local_name, place.aliases, place.address].filter(Boolean)))
            .map(place => ({ place, distance_m: null }));
        return ready && mode === 'viewport' ? places.filter(({ place }) => viewport && isPlaceInViewport(place, viewport)) : places;
    }, [savedOnly, savedDetails, category, savedKeyword, places, ready, viewport, mode, savedRegion, regions, categoryGroups]);
    const listLoading = savedOnly ? savedLoading : loading;
    const groups = groupCatalogPlaces(visible.map(({ place, distance_m }) => ({ ...place, distance_m })), regions);
    const displayedRegion = savedOnly ? savedRegion : region;
    const selectedRegion = regions.find(item => item.key === displayedRegion.region);
    const selectedArea = selectedRegion?.areas.find(item => item.key === displayedRegion.area);
    const regionName = selectedArea ? `${selectedRegion?.label} / ${selectedArea.label}`
        : displayedRegion.region === 'other' ? '미분류 지역'
            : selectedRegion ? `${selectedRegion.label} ${displayedRegion.area === 'other' ? '소지역 미지정' : '전체'}` : '';
    const searchScope = savedOnly ? regionName || '전체 저장 장소'
        : mode === 'nearby' && nearbyArea ? '내 주변 ' + radiusLabel(nearbyArea.radius)
            : mode === 'viewport' && ready ? ['현재 지도 범위', regionName].filter(Boolean).join(' · ')
                : regionName || (mode === 'viewport' && initialPosition ? '여행 지역 주변' : '전체 지역');

    function updateViewport(event: MapEvent) {
        const next = event.map.getBounds()?.toJSON();
        if (next) setViewport(next);
    }

    async function locate() {
        setError('');
        try {
            await myLocation.locate(map.current);
        } catch (problem) {
            setError(errorMessage(problem));
        }
    }

    const searchText = placeSearchKeyword(keyword);
    const previousFilters = useRef('');
    const filterKey = JSON.stringify([searchText, category, region]);
    const searchAfterTyping = useEffectEvent((text: string) => {
        void runSearch(nearbyArea ? { mode: 'nearby', radius: nearbyArea.radius, center: nearbyArea }
            : { mode: region.region || text ? 'keyword' : 'viewport' }, text, category, region);
    });
    useEffect(() => {
        if (!memberAuthConfigured || !initialized || savedOnly) return;
        if (previousFilters.current === filterKey) return;
        if (!previousFilters.current && !searchText && !category.length && !region.region) {
            previousFilters.current = filterKey;
            return;
        }
        const timer = window.setTimeout(() => {
            previousFilters.current = filterKey;
            searchAfterTyping(searchText);
        }, 250);
        keywordTimer.current = timer;
        return () => window.clearTimeout(timer);
    }, [initialized, savedOnly, searchText, category.length, region.region, filterKey]);

    function selectCategory(next: string[]) {
        setCategory(next);
    }

    function selectRegion(next: CatalogRegionFilter) {
        if (savedOnly) return;
        setRegion(next);
    }

    function searchNearby(nextRadius: number) {
        setSavedOnly(false);
        window.clearTimeout(keywordTimer.current);
        void runSearch({ mode: 'nearby', radius: nextRadius }, searchText, category, ALL_CATALOG_REGIONS)
            .then(success => {
                if (success) {
                    setRegion(ALL_CATALOG_REGIONS);
                    setRadius(nextRadius);
                }
            });
    }

    const focusSelectedPlace = useEffectEvent(() => {
        const place = cameraRequest?.place;
        if (!ready || !map.current || !place || place.lat === null || place.lng === null) return;
        focusMapPoint(map.current, { lat: place.lat, lng: place.lng }, {
            leftInset: dockRef.current?.offsetWidth ?? 0,
            inset: compact ? bottomInset : 0,
        });
    });
    useEffect(() => { focusSelectedPlace(); }, [ready, cameraRequest]);

    useLayoutEffect(() => {
        if (selected) {
            closeRef.current?.focus({ preventScroll: true });
            if (compact && listRef.current) listRef.current.scrollTop = 0;
            return;
        }
        const previous = previousList.current;
        if (!previous) return;
        previousList.current = null;
        if (compact && listRef.current) listRef.current.scrollTop = previous.top;
        previous.opener?.focus({ preventScroll: true });
    }, [compact, selected]);

    function openDetails(place: CatalogPlace, opener: HTMLElement | null = null) {
        if (!selected) previousList.current = { top: listRef.current?.scrollTop ?? 0, opener };
        if (compact && snap === 'peek') setSnap('half');
        setActivePlaceId(place.id);
        setCameraRequest({ place });
        setSelected(place);
        setPlaceId(place.id);
    }

    function closeDetails() {
        closeUrlPanel('place');
        setSelected(undefined);
    }

    const viewportSearch = <button type="button" className="btn min-h-10 rounded-full border-line bg-paper px-3 text-ink shadow-pop hover:bg-bg"
        disabled={!memberAuthConfigured || loading}
        onClick={() => {
            window.clearTimeout(keywordTimer.current);
            setSavedOnly(false);
            void runSearch({ mode: 'viewport' }, searchText, category, region);
        }}>
        <Search className="size-4" aria-hidden="true" />이 지역에서 검색
    </button>;
    const gpsButton = <button type="button" className="icon-btn size-10 shrink-0 border border-line bg-paper text-ink shadow-pop"
        aria-label="내 위치로 이동" title="내 위치로 이동" disabled={locating} onClick={locate}>
        <LocateFixed className="size-5" aria-hidden="true" />
    </button>;

    const nearbyButton = <button type="button" aria-haspopup="dialog" className={`btn min-h-10 shrink-0 ${nearbyArea && !savedOnly ? 'btn-soft' : 'btn-outline'}`}
            disabled={!memberAuthConfigured || !initialized || loading || locating} onClick={() => setNearbyOpen(true)}>
            <Radar className="size-4" aria-hidden="true" />내 주변 · {radiusLabel(radius)}
        </button>;
    const searchBox = <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <label className="relative min-w-0">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
                <input type="search" className={field + ' w-full pl-9'} aria-label={savedOnly ? '저장한 장소 검색' : '장소 검색'}
                    placeholder={savedOnly ? '저장한 장소 검색' : initialTripId ? '등록된 장소 이름 검색' : '장소 이름·현지어·주소'}
                    value={savedOnly ? savedKeyword : keyword} onChange={event => (savedOnly ? setSavedKeyword : setKeyword)(event.target.value)} />
            </label>
            {nearbyButton}
    </div>;
    const detail = selected ? {
        id: selected.id,
        heading: <PlaceDetailHeading place={selected} onClose={closeDetails} closeRef={closeRef} />,
        body: <PlaceDetail key={selected.id} place={selected} target={target}
            canEdit={authenticated && isAdminRole(role)}
            saving={authenticated ? { saved: saved.includes(selected.id), busy: saving, toggle: () => toggle(selected.id) } : undefined} />,
    } : undefined;

    return (
        <div className="flex h-dvh flex-col overflow-hidden">
            <AppHeader>{initialTripId && <a href={`#/trip/${initialTripId}`} className="btn btn-outline">일정으로</a>}</AppHeader>
            <PlaceMapLayout label="장소 목록" onBottomInsetChange={setBottomInset} sheet={{ snap, onSnapChange: setSnap }}
                workspace={{ scroller: listRef, dock: dockRef, detail }} mapActions={ready && <>
                {(viewportChanged || mode !== 'viewport' || savedOnly) && viewportSearch}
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
                            defaultCenter={initialPosition ?? DEFAULT_MAP_CENTER} {...BASE_MAP_OPTIONS} fullscreenControl={!compact}
                            onBoundsChanged={(event: MapCameraChangedEvent) => { map.current = event.map; }}
                            onIdle={updateViewport}>
                            {!savedOnly && <NearbyCircle area={nearbyArea} />}
                            <MyLocationMarker position={myLocation.position ?? (nearbyArea ? { lat: nearbyArea.lat, lng: nearbyArea.lng } : null)} />
                            <MapClusters items={visible} positionOf={placeResultPosition} render={({ place }) => {
                                if (place.lat === null || place.lng === null) return null;
                                const active = activePlaceId === place.id;
                                const marker = catalogPlaceMarker(place);
                                return (
                                    <AdvancedMarker key={place.id} position={{ lat: place.lat, lng: place.lng }} title={place.name}
                                        anchorLeft="-50%" anchorTop="-50%" zIndex={active ? 1000 : 100} onClick={() => openDetails(place)}>
                                        <PlaceMarker icon={marker.category} color={marker.color} selected={active} />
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
            </>} heading={
                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-2">
                        <div>
                            <h2 className="font-semibold">{savedOnly ? '저장한 장소' : '장소 검색 결과'}</h2>
                            <p role="status" className="mt-0.5 text-xs text-muted">{searchScope}{!listLoading && ` · ${visible.length}곳`}</p>
                        </div>
                        {authenticated && <div className="flex flex-wrap items-center gap-2">
                            <button type="button" className="chip" aria-pressed={savedOnly} onClick={() => setSavedOnly(value => !value)}>{savedOnly ? '지도 결과 보기' : '저장한 장소 보기'}</button>
                            <button type="button" className="btn btn-text px-2" onClick={() => {
                                setReportBias(map.current?.getCenter()?.toJSON() ?? initialPosition);
                                setReportOpen(true);
                            }}>신규 장소 제보</button>
                        </div>}
                    </div>
            }>
                    <div className="sticky top-0 z-[2] grid min-w-0 gap-2 border-b border-line bg-paper px-3 py-2">
                        {searchBox}
                        <fieldset disabled={!savedOnly && (!memberAuthConfigured || !initialized || loading)}>
                            <CatalogRegionFilters value={savedOnly ? savedRegion : region} onChange={savedOnly ? setSavedRegion : selectRegion} />
                        </fieldset>
                        {categoryFilters}
                    </div>
                    {!memberAuthConfigured && <p role="alert" className="px-4 py-2 text-sm">장소 데이터 연결 설정이 필요합니다.</p>}
                    {error && <p role="alert" className="px-4 py-2 text-sm text-danger">{error}</p>}
                    {authenticated && savedError && <p role="alert" className="px-4 py-2 text-sm text-danger">저장한 장소를 불러오지 못했습니다. <button type="button" className="underline" onClick={retry}>다시 불러오기</button></p>}
                    {!savedOnly && !loading && places.length >= CATALOG_SEARCH_LIMIT && <p role="status" className="shrink-0 border-b border-line bg-primary-soft px-4 py-2 text-xs text-primary-ink">
                        검색 한도인 {CATALOG_SEARCH_LIMIT}곳까지 불러왔습니다. 검색 조건을 좁히거나 지도를 확대하고 ‘이 지역에서 검색’을 눌러 더 좁은 범위를 확인하세요.
                    </p>}
                    <div id="explorer-results" className="min-w-0">
                        {listLoading ? <LoadingSkeleton label="장소 검색 중" count={5} className="p-2" /> : (
                        <CatalogRegionList groups={groups} className="min-w-0" sticky={false}
                            renderPlace={place => <li key={place.id} className={`flex items-center border-l-2 ${activePlaceId === place.id ? 'border-primary bg-primary-soft' : 'border-transparent'}`}>
                                <button type="button" aria-pressed={activePlaceId === place.id}
                                    className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left hover:bg-bg"
                                    onClick={event => openDetails(place, event.currentTarget)}>
                                    <PlaceCategoryIcon {...catalogPlaceMarker(place)} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block break-words font-semibold">{place.name}</span>
                                        {place.short_description?.trim() && <span className="block truncate text-xs text-muted" title={place.short_description}>{place.short_description}</span>}
                                        <span className="block text-sm text-muted">{placeCategoryLabel(place.category)}{place.closed_at && ' · 폐업'}{place.distance_m !== null && ' · ' + Math.round(place.distance_m) + 'm'}</span>
                                    </span>
                                    {authenticated && saved.includes(place.id) && <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-md bg-primary-soft px-1.5 py-1 text-xs font-semibold text-primary-ink">
                                        <Bookmark className="size-3.5 fill-current" aria-hidden="true" />저장됨
                                    </span>}
                                </button>
                                {ready && place.lat !== null && place.lng !== null && (
                                    <button type="button" aria-label={place.name + " 지도 보기"}
                                        className="icon-btn mr-2 shrink-0" onClick={() => {
                                            closeDetails();
                                            setActivePlaceId(place.id);
                                            setCameraRequest({ place });
                                        }}><MapPin className="size-4" aria-hidden="true" /></button>
                                )}
                            </li>} />)}
                        {!visible.length && !listLoading && (savedOnly || !error) && !(savedOnly && savedError) && (
                            <div className="grid justify-items-center gap-2 px-6 py-10 text-center text-sm text-muted">
                                <MapPin className="size-6" aria-hidden="true" />
                                <p className="font-medium text-ink">{savedOnly ? '조건에 맞는 저장 장소가 없습니다.' : ready && mode === 'viewport' ? '지도에 표시된 장소가 없습니다.' : '검색 결과가 없습니다.'}</p>
                                {!savedOnly && ready && <p>지도를 이동한 뒤 ‘이 지역에서 검색’을 누르거나 검색 조건을 바꿔 보세요.</p>}
                            </div>
                        )}
                    </div>
            </PlaceMapLayout>
            <PlaceMapFilterDialog open={nearbyOpen} radius={radius} loading={loading}
                onClose={() => setNearbyOpen(false)} onNearby={searchNearby} />
            {reportOpen && authenticated && <NewPlaceReportDialog bias={reportBias} onClose={() => setReportOpen(false)} />}

        </div>
    );
}

function isPlaceInViewport(place: CatalogPlace, { south, north, west, east }: Bounds) {
    const { lat, lng } = place;
    if (lat === null || lng === null || lat < south || lat > north) return false;
    return west <= east ? lng >= west && lng <= east : lng >= west || lng <= east;
}
