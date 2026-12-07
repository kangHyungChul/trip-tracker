import { usePlaceSearch } from '../hooks/usePlaceSearch';
import { useMyLocation } from '../hooks/useMyLocation';
import { useTripTarget } from '../hooks/useTripTarget';
import { NearbyCircle } from '../components/NearbyCircle';
import { PlaceDetailModal } from '../components/PlaceDetailModal';
import { PlaceMapFilterDialog } from '../components/PlaceMapFilterDialog';
import { useMemberAccount } from '../hooks/useMemberAccount';
import { useSavedPlaces } from '../hooks/useSavedPlaces';
import { PlaceMapLayout, usePlaceSheetLayout } from '../components/PlaceMapLayout';
import { CatalogRegionFilters } from '../components/CatalogRegionFilters';
import { CatalogRegionList } from '../components/CatalogRegionList';
import { useCatalogRegions } from '../hooks/useCatalogRegions';
import { ALL_CATALOG_REGIONS, groupCatalogPlaces, type CatalogRegionFilter } from '../lib/catalogRegions';
import { PlaceCategoryChips } from '../components/PlaceCategoryChips';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { AdvancedMarker, Map, type MapCameraChangedEvent, type MapEvent } from '@vis.gl/react-google-maps';
import { AppHeader } from '../components/AppHeader';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { PlaceCategoryIcon } from '../components/PlaceCategoryIcon';
import { PlaceMarker } from '../components/PlaceMarker';
import { MyLocationMarker } from '../components/MyLocationMarker';
import { MapClusters } from '../components/MapClusters';
import { focusMapPoint } from '../lib/mapCamera';
import { ChevronDown, ChevronRight, LocateFixed, MapPin, Radar, Search } from 'lucide-react';
import { isMapsLoading, useMaps, useMapsReady } from '../hooks/useMaps';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { errorMessage } from '../lib/errors';
import { BASE_MAP_OPTIONS, DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM, PLACE_MAP_ZOOM } from '../lib/googleMaps';
import { memberAuthConfigured } from '../lib/memberAuth';
import { CATALOG_SEARCH_LIMIT, catalogPlaceMarker, NEARBY_RADII, radiusLabel, type CatalogPlace, type PlaceResult, type SearchArea } from '../lib/placeCatalog';
import { matchesPlaceSearch, placeSearchKeyword } from '../lib/placeSearchText';
import { categoryMatches, placeCategoryLabel } from '../lib/placeCategories';

type Bounds = Extract<SearchArea, { south: number }>;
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
    const myLocation = useMyLocation();
    const locating = myLocation.locating;
    const [keyword, setKeyword] = useState('');
    const [category, setCategory] = useState<string[]>([]);
    const [region, setRegion] = useState<CatalogRegionFilter>(ALL_CATALOG_REGIONS);
    const [radius, setRadius] = useState(500);
    const [mapFilter, setMapFilter] = useState<'region' | 'nearby'>();
    const [selected, setSelected] = useState<CatalogPlace>();
    const [activePlaceId, setActivePlaceId] = useState<string>();
    const { user } = useMemberAccount();
    const authenticated = Boolean(user);
    const [savedOnly, setSavedOnly] = useState(false);
    const [savedKeyword, setSavedKeyword] = useState('');
    const { saved, saving, savedError, savedLoading, savedDetails, retry, toggle } = useSavedPlaces(user?.id, savedOnly);
    const target = useTripTarget({ authenticated, initialTripId, initialDayId });
    const initialPosition = target.initialPosition;
    const { places, initialized, nearbyArea, mode, searchedViewport, submittedKeyword, loading, status, error, setError, runSearch }
        = usePlaceSearch(map, viewport, ready || mapLoading, initialPosition, setActivePlaceId);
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
        if (savedOnly) return savedDetails.filter(place => categoryMatches(place.category, category)
            && matchesPlaceSearch(placeSearchKeyword(savedKeyword), [place.name, place.local_name, place.aliases, place.address].filter(Boolean)))
            .map(place => ({ place, distance_m: null }));
        return ready ? places.filter(({ place }) => viewport && isPlaceInViewport(place, viewport)) : places;
    }, [savedOnly, savedDetails, category, savedKeyword, places, ready, viewport]);
    const listLoading = savedOnly ? savedLoading : loading;
    const groups = groupCatalogPlaces(visible.map(({ place, distance_m }) => ({ ...place, distance_m })), regions);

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

    function search(event: FormEvent) {
        event.preventDefault();
        if (savedOnly) return;
        void runSearch(!region.region && !keyword.trim() ? { mode: 'viewport' } : { mode: 'keyword' }, keyword, category, region);
    }

    function selectCategory(next: string[]) {
        setCategory(next);
        if (savedOnly) return;
        void runSearch(nearbyArea ? { mode: 'nearby', radius: nearbyArea.radius, center: nearbyArea }
            : { mode: mode === 'keyword' ? 'keyword' : 'viewport' }, submittedKeyword, next, region);
    }

    function selectRegion(next: CatalogRegionFilter) {
        setSavedOnly(false);
        void runSearch({ mode: next.region || submittedKeyword.trim() ? 'keyword' : 'viewport' }, submittedKeyword, category, next)
            .then(success => { if (success) setRegion(next); });
    }

    function searchNearby(nextRadius: number) {
        setSavedOnly(false);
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
        setSelected(place);
    }

    const viewportSearch = <button type="button" className="btn min-h-10 rounded-full border-line bg-paper px-3 text-ink shadow-pop hover:bg-bg"
        disabled={!memberAuthConfigured || loading}
        onClick={() => { setSavedOnly(false); void runSearch({ mode: 'viewport' }, submittedKeyword, category, region); }}>
        <Search className="size-4" aria-hidden="true" />이 지역에서 검색
    </button>;
    const gpsButton = <button type="button" className="icon-btn size-10 shrink-0 border border-line bg-paper text-ink shadow-pop"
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
                                <input className={field + ' pl-9'} aria-label={savedOnly ? '저장한 장소 검색' : '장소 검색'}
                                    placeholder={savedOnly ? '저장한 장소 검색' : initialTripId ? '등록된 장소 이름 검색' : '장소 이름·현지어·주소'}
                                    value={savedOnly ? savedKeyword : keyword} onChange={event => (savedOnly ? setSavedKeyword : setKeyword)(event.target.value)} />
                            </label>

                            {!savedOnly && <button className="btn btn-primary shrink-0" disabled={!memberAuthConfigured || loading}>검색</button>}
                        </form>
                        {!compact && categoryFilters}
                        {!compact && <div className="grid min-w-0 gap-2 border-t border-line pt-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                            <fieldset disabled={!memberAuthConfigured || !initialized || loading} className="min-w-0 max-w-xl">
                                <legend className="mb-1 text-xs font-semibold text-muted">지역별 검색</legend>
                                <CatalogRegionFilters value={region} onChange={selectRegion} />
                            </fieldset>
                            <div className="flex min-w-0 items-end gap-2">
                                <label className="grid min-w-0 flex-1 gap-1 text-xs font-semibold text-muted sm:flex-none">내 위치 반경
                                    <select className="place-field h-10 min-w-0" value={radius} onChange={event => setRadius(Number(event.target.value))}>
                                        {NEARBY_RADII.map(value => <option key={value} value={value}>{radiusLabel(value)}</option>)}
                                    </select>
                                </label>
                                <button type="button" className="btn btn-outline h-10 shrink-0" disabled={!memberAuthConfigured || loading || locating}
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
                    {compact && <div className="pointer-events-none absolute inset-x-3 top-2 flex items-start gap-2">
                        <button type="button" aria-haspopup="dialog" className={`btn pointer-events-auto min-h-10 min-w-0 rounded-full px-3 shadow-pop ${region.region ? 'btn-soft' : 'btn-outline'}`}
                            disabled={!memberAuthConfigured || !initialized || loading} onClick={() => setMapFilter('region')}>
                            <span className="truncate">{regionLabel}</span><ChevronDown className="size-4 shrink-0" aria-hidden="true" />
                        </button>
                        <button type="button" aria-haspopup="dialog" className={`btn pointer-events-auto min-h-10 shrink-0 rounded-full px-3 shadow-pop ${nearbyArea ? 'btn-soft' : 'btn-outline'}`}
                            disabled={!memberAuthConfigured || loading || locating} onClick={() => setMapFilter('nearby')}>
                            <Radar className="size-4" aria-hidden="true" />내 주변 · {radiusLabel(radius)}
                        </button>
                    </div>}
                </>} heading={
                        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line px-4 py-2">
                            <div>
                                <h2 className="font-semibold">{savedOnly ? '저장한 장소' : ready ? '지도에 보이는 장소' : '검색 결과'} {!listLoading && <span className="text-sm font-normal tabular-nums text-muted">{visible.length}</span>}</h2>
                                {!savedOnly && status && !loading && <p role="status" className="mt-1 text-xs text-muted">{status}</p>}
                            </div>
                            {authenticated && <button type="button" className="chip" aria-pressed={savedOnly} onClick={() => setSavedOnly(value => !value)}>{savedOnly ? '지도 결과 보기' : '저장한 장소 보기'}</button>}
                        </div>
                }>
                        {compact && <div className="border-b border-line px-3 py-2">{categoryFilters}</div>}
                        {authenticated && savedError && <p role="alert" className="px-4 py-2 text-sm text-danger">저장한 장소를 불러오지 못했습니다. <button type="button" className="underline" onClick={retry}>다시 불러오기</button></p>}
                        {!savedOnly && !loading && places.length >= CATALOG_SEARCH_LIMIT && <p role="status" className="shrink-0 border-b border-line bg-primary-soft px-4 py-2 text-xs text-primary-ink">
                            검색 한도인 {CATALOG_SEARCH_LIMIT}곳까지 불러왔습니다. 검색 조건을 좁히거나 지도를 확대하고 ‘이 지역에서 검색’을 눌러 더 좁은 범위를 확인하세요.
                        </p>}
                        <div id="explorer-results" className="min-w-0">
                            {listLoading ? <LoadingSkeleton label="장소 검색 중" count={5} className="p-2" /> : (
                            <CatalogRegionList groups={groups} className="min-w-0"
                                renderPlace={place => <li key={place.id} className={`flex items-center border-l-2 ${activePlaceId === place.id ? 'border-primary bg-primary-soft' : 'border-transparent'}`}>
                                    <button type="button" aria-pressed={activePlaceId === place.id}
                                        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left hover:bg-bg"
                                        onClick={() => {
                                            if (!ready) { openDetails(place); return; }
                                            setActivePlaceId(place.id);
                                            if (map.current && place.lat !== null && place.lng !== null) {
                                                focusMapPoint(map.current, { lat: place.lat, lng: place.lng });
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
                            {!visible.length && !listLoading && (savedOnly || !error) && !(savedOnly && savedError) && (
                                <div className="grid justify-items-center gap-2 px-6 py-10 text-center text-sm text-muted">
                                    <MapPin className="size-6" aria-hidden="true" />
                                    <p className="font-medium text-ink">{savedOnly ? '조건에 맞는 저장 장소가 없습니다.' : ready ? '지도에 표시된 장소가 없습니다.' : '검색 결과가 없습니다.'}</p>
                                    {!savedOnly && ready && <p>지도를 이동한 뒤 ‘이 지역에서 검색’을 누르거나 검색 조건을 바꿔 보세요.</p>}
                                </div>
                            )}
                        </div>
                </PlaceMapLayout>
            </main>
            <PlaceMapFilterDialog kind={compact ? mapFilter : undefined} region={region} radius={radius} loading={loading}
                onClose={() => setMapFilter(undefined)} onRegion={selectRegion} onNearby={searchNearby} />
            <PlaceDetailModal place={selected} onClose={() => setSelected(undefined)} target={target}
                saving={authenticated ? { saved: Boolean(selected && saved.includes(selected.id)), busy: saving, toggle: () => selected ? toggle(selected.id) : Promise.resolve() } : undefined} />
        </div>
    );
}

function isPlaceInViewport(place: CatalogPlace, { south, north, west, east }: Bounds) {
    const { lat, lng } = place;
    if (lat === null || lng === null || lat < south || lat > north) return false;
    return west <= east ? lng >= west && lng <= east : lng >= west || lng <= east;
}
