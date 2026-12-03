import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AdvancedMarker, APILoadingStatus, Map, useMap, type MapCameraChangedEvent, type MapEvent } from '@vis.gl/react-google-maps';
import { AppHeader } from '../components/AppHeader';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { Modal, ModalHead } from '../components/Modal';
import { PlaceCategoryIcon } from '../components/PlaceCategoryIcon';
import { CatalogMapPin } from '../components/CatalogMapPin';
import { Bookmark, ChevronRight, LocateFixed, MapPin, Search } from 'lucide-react';
import { useMaps, useMapsReady } from '../hooks/useMaps';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { errorMessage } from '../lib/errors';
import { catalogDetailText, catalogMenu, catalogMenuPhoto, categoryPlaceFields, hasCatalogMenu } from '../lib/catalogDetails';
import { BASE_MAP_OPTIONS, DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM, PLACE_MAP_ZOOM } from '../lib/googleMaps';
import { gmaps, safeURL } from '../lib/links';
import { getMemberClient, memberAuthConfigured } from '../lib/memberAuth';
import { addCatalogPlaceToTrip, catalogPlaceMarker, findCatalogPlaces, type CatalogPlace, type PlaceResult, type SearchArea } from '../lib/placeCatalog';
import { PLACE_CATEGORIES, placeCategoryLabel } from '../lib/placeCategories';
import { readAllTrips } from '../lib/tripStore';
import { lastDayKey, writeItem } from '../lib/storage';

type Bounds = Extract<SearchArea, { south: number }>;
const distances = [100, 300, 500, 1000];

export function PlacesPage({ initialTripId, initialDayId }: { initialTripId?: string; initialDayId?: string }) {
    const ready = useMapsReady();
    const isPhone = useMediaQuery(PHONE_QUERY);
    const { config, status: mapsStatus } = useMaps();
    const mapLoading = mapsStatus === APILoadingStatus.NOT_LOADED || mapsStatus === APILoadingStatus.LOADING;
    const [viewport, setViewport] = useState<Bounds>();
    const map = useRef<google.maps.Map>(undefined);
    const sequence = useRef(0);
    const [initialized, setInitialized] = useState(false);
    const [nearbyArea, setNearbyArea] = useState<{ lat: number; lng: number; radius: number }>();
    const [locating, setLocating] = useState(false);
    const [detailMessage, setDetailMessage] = useState<{ text: string; error?: boolean }>();
    const [keyword, setKeyword] = useState('');
    const [category, setCategory] = useState('');
    const [radius, setRadius] = useState(500);
    const [places, setPlaces] = useState<PlaceResult[]>([]);
    const [selected, setSelected] = useState<CatalogPlace>();
    const [activePlaceId, setActivePlaceId] = useState<string>();
    const [memberId, setMemberId] = useState<string>();
    const [bookmarkState, setBookmarks] = useState<{ owner: string; ids: string[] }>();
    const authenticated = Boolean(memberId);
    const saved = bookmarkState?.owner === memberId ? bookmarkState?.ids ?? [] : [];
    const [saving, setSaving] = useState(false);
    const [savedOnly, setSavedOnly] = useState(false);
    const [loading, setLoading] = useState(memberAuthConfigured);
    const [status, setStatus] = useState('');
    const [error, setError] = useState('');
    const [trips] = useState(() => readAllTrips().flatMap(item => item.status === 'ok' ? [item.trip] : []));
    const [tripId, setTripId] = useState(trips.find(trip => trip.id === initialTripId && trip.days.length)?.id ?? trips.find(trip => trip.days.length)?.id ?? '');
    const [dayId, setDayId] = useState(() => trips.find(trip => trip.id === initialTripId)?.days.some(day => day.id === initialDayId) ? initialDayId ?? '' : '');
    const targetTrip = trips.find(trip => trip.id === tripId);
    const days = targetTrip?.days ?? [];
    const fixedDay = initialTripId === tripId && initialDayId ? days.find(day => day.id === initialDayId) : undefined;
    const firstPin = visibleFirstPin(places);
    const field = 'w-full rounded-lg border border-line bg-paper px-3 py-2';

    useEffect(() => {
        if (!memberAuthConfigured) return;
        let active = true;
        let unsubscribe: (() => void) | undefined;
        const request = ++sequence.current;
        void findCatalogPlaces('', '').then(results => {
            if (active && sequence.current === request) setPlaces(results);
        }).catch(() => {
            if (active && sequence.current === request) setError('공개 장소를 불러오지 못했습니다.');
        }).finally(() => {
            if (active && sequence.current === request) {
                setLoading(false);
                setInitialized(true);
            }
        });
        void getMemberClient().then(client => {
            if (!active) return;
            const { data } = client.auth.onAuthStateChange((_event, session) => setMemberId(session?.user.id));
            unsubscribe = () => data.subscription.unsubscribe();
        }).catch(() => {});
        return () => { active = false; unsubscribe?.(); };
    }, []);

    useEffect(() => {
        if (!memberId) return;
        let active = true;
        void getMemberClient().then(async client => {
            const result = await client.from('saved_catalog_places').select('place_id');
            if (active && !result.error) setBookmarks({ owner: memberId, ids: (result.data ?? []).map(item => item.place_id) });
        }).catch(() => {});
        return () => { active = false; };
    }, [memberId]);

    const filtered = authenticated && savedOnly ? places.filter(result => saved.includes(result.place.id)) : places;
    const visible = ready
        ? filtered.filter(({ place }) => viewport && isPlaceInViewport(place, viewport))
        : filtered;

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

    async function search(event: FormEvent) {
        event.preventDefault();
        const fromMap = (event.nativeEvent as SubmitEvent).submitter?.hasAttribute('data-viewport-search');
        await runSearch(false, Boolean(initialTripId && keyword.trim() && !fromMap));
    }

    function selectCategory(next: string) {
        if (next === category) return;
        setCategory(next);
        void runSearch(false, false, next, nearbyArea);
    }

    async function runSearch(nearby: boolean, catalogWide = false, categoryFilter = category, gpsArea?: typeof nearbyArea) {
        const request = ++sequence.current;
        setLoading(true);
        setError('');
        setStatus('');
        try {
            let area: SearchArea | undefined = catalogWide ? undefined : (map.current?.getBounds()?.toJSON() ?? viewport);
            if (gpsArea) area = { center_lat: gpsArea.lat, center_lng: gpsArea.lng, radius_m: gpsArea.radius };
            if (nearby) {
                const point = await currentLocation();
                if (request !== sequence.current) return;
                area = { center_lat: point.lat, center_lng: point.lng, radius_m: radius };
            }
            const results = await findCatalogPlaces(keyword, categoryFilter, area);
            if (request !== sequence.current) return;
            setPlaces(results);
            if (catalogWide && map.current) {
                const bounds = new google.maps.LatLngBounds();
                for (const { place } of results) {
                    if (place.lat !== null && place.lng !== null) bounds.extend({ lat: place.lat, lng: place.lng });
                }
                if (!bounds.isEmpty()) {
                    if (bounds.getNorthEast().equals(bounds.getSouthWest())) {
                        map.current.setCenter(bounds.getCenter());
                        map.current.setZoom(15);
                    } else {
                        map.current.fitBounds(bounds, 32);
                    }
                }
            }
            setInitialized(true);
            setActivePlaceId(undefined);
            setNearbyArea(area && 'center_lat' in area
                ? { lat: area.center_lat, lng: area.center_lng, radius: area.radius_m }
                : undefined);
            if (area && 'radius_m' in area) {
                const distance = area.radius_m;
                setStatus('내 위치에서 반경 ' + (distance === 1000 ? '1km' : distance + 'm') + ' · 직선거리');
            }
        } catch (problem) {
            if (request === sequence.current) setError(errorMessage(problem, '장소를 검색하지 못했습니다.'));
        } finally {
            if (request === sequence.current) setLoading(false);
        }
    }

    function openDetails(place: CatalogPlace) {
        setActivePlaceId(place.id);
        setDetailMessage(undefined);
        setSelected(place);
    }


    async function toggleSaved(place: CatalogPlace) {
        if (!memberId) return;
        setSaving(true);
        setDetailMessage(undefined);
        try {
            const client = await getMemberClient();
            const exists = saved.includes(place.id);
            const result = exists
                ? await client.from('saved_catalog_places').delete().eq('place_id', place.id)
                : await client.from('saved_catalog_places').insert({ place_id: place.id });
            if (result.error) throw result.error;
            setBookmarks(previous => {
                const ids = previous?.owner === memberId ? previous.ids : saved;
                return { owner: memberId, ids: exists ? ids.filter(id => id !== place.id) : [...new Set([...ids, place.id])] };
            });
        } catch (problem) {
            setDetailMessage({ text: errorMessage(problem, '장소를 저장하지 못했습니다.'), error: true });
        } finally {
            setSaving(false);
        }
    }

    function addSelected(event: FormEvent) {
        event.preventDefault();
        if (!selected) return;
        try {
            const targetDay = dayId || days[0]?.id || '';
            addCatalogPlaceToTrip(selected, tripId, targetDay);
            writeItem(lastDayKey(tripId), targetDay);
            setDetailMessage({ text: selected.name + '을(를) 일정에 담았습니다.' });
        } catch (problem) {
            setDetailMessage({ text: errorMessage(problem, '일정에 담지 못했습니다.'), error: true });
        }
    }


    return (
        <>
            <AppHeader><a href={initialTripId ? `#/trip/${initialTripId}` : '#/'} className="btn btn-soft">{initialTripId ? '일정으로' : '여행 목록'}</a><a href="#/account" className="btn btn-soft">내 계정</a></AppHeader>
            <main className="mx-auto max-w-[1520px] px-4 py-5 sm:px-6 lg:px-8">
                <h1 className="mb-4 text-xl font-semibold">장소 탐색</h1>
                {!memberAuthConfigured && <p role="alert">장소 데이터 연결 설정이 필요합니다.</p>}
                <div className="mb-4 grid gap-3 rounded-xl border border-line bg-paper p-3 sm:p-4 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center">
                    <form id="place-search" onSubmit={search} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                        <label className="relative min-w-0">
                            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                            <input className={field + ' pl-9'} aria-label="장소 검색" placeholder={initialTripId ? '등록된 장소 이름 검색' : '장소 이름·현지어·주소'} value={keyword} onChange={event => setKeyword(event.target.value)} />
                        </label>

                        <button className="btn btn-outline shrink-0" disabled={!memberAuthConfigured || loading}>검색</button>
                    </form>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-4">
                        <label className="inline-flex items-center gap-2 text-sm font-medium">
                            내 위치 반경
                            <select className="rounded-lg border border-line bg-paper px-2 py-1 text-sm" value={radius} onChange={event => setRadius(Number(event.target.value))}>
                                {distances.map(value => <option key={value} value={value}>{value === 1000 ? '1km' : value + 'm'}</option>)}
                            </select>
                        </label>
                        <button type="button" className="btn btn-outline" disabled={!memberAuthConfigured || loading || locating} onClick={() => void runSearch(true)}>
                            <LocateFixed className="size-4" aria-hidden="true" />내 주변 검색
                        </button>
                    </div>
                </div>
                <div role="group" aria-label="장소 카테고리" className="mb-4 flex flex-wrap gap-1.5">
                    {[{ key: '', label: '전체' }, ...PLACE_CATEGORIES].map(group => (
                        <button key={group.key} type="button" aria-pressed={category === group.key}
                            disabled={!memberAuthConfigured || !initialized}
                            className={`rounded-full border px-3 py-1.5 text-sm font-medium ${category === group.key ? 'border-green bg-light text-accent-ink' : 'border-line bg-paper text-muted hover:text-ink'}`}
                            onClick={() => selectCategory(group.key)}>{group.label}</button>
                    ))}
                </div>
                {error && <p role="alert" className="mb-3 rounded-lg border border-danger/20 bg-paper p-3 text-sm text-danger">{error}</p>}

                <div className="grid overflow-hidden rounded-xl border border-line bg-paper lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                    {(mapLoading || (ready && memberAuthConfigured && !initialized)) && <LoadingSkeleton label="지도 불러오는 중" shape="map" className="h-[45dvh] min-h-72 bg-bg p-3 lg:h-[640px]" />}
                    {!mapLoading && !ready && (
                        <div className="grid min-h-28 place-items-center border-b border-line bg-bg px-4 text-center text-sm text-muted lg:border-r lg:border-b-0">
                            지도에 연결할 수 없습니다. 목록에서 장소를 찾을 수 있습니다.
                        </div>
                    )}
                    {ready && (initialized || !memberAuthConfigured) && (
                        <div className="relative h-[45dvh] min-h-72 overflow-hidden lg:h-[640px]">
                            <Map mapId={config.mapId} defaultZoom={firstPin ? PLACE_MAP_ZOOM : DEFAULT_MAP_ZOOM}
                                defaultCenter={firstPin ?? DEFAULT_MAP_CENTER} {...BASE_MAP_OPTIONS} fullscreenControl={!isPhone}
                                onBoundsChanged={(event: MapCameraChangedEvent) => { map.current = event.map; }}
                                onIdle={updateViewport}>
                                <NearbyCircle area={nearbyArea} />
                                {filtered.map(({ place }) => {
                                    if (place.lat === null || place.lng === null) return null;
                                    const active = activePlaceId === place.id;
                                    return (
                                        <AdvancedMarker key={place.id} position={{ lat: place.lat, lng: place.lng }} title={place.name}
                                            zIndex={active ? 1000 : undefined} onClick={() => openDetails(place)}>
                                            <CatalogMapPin {...catalogPlaceMarker(place)} active={active} />
                                        </AdvancedMarker>
                                    );
                                })}
                            </Map>
                            <div className="pointer-events-none absolute inset-x-2 bottom-9 flex flex-wrap items-center justify-center gap-2">
                                <button form="place-search" type="submit" data-viewport-search className="btn btn-primary pointer-events-auto min-h-10 rounded-full shadow-sm" disabled={!memberAuthConfigured || loading}>
                                    <Search className="size-4" aria-hidden="true" />지금 위치 조회
                                </button>
                                <button type="button" className="btn btn-outline pointer-events-auto min-h-10 rounded-full bg-paper shadow-sm"
                                    aria-label="내 위치로 이동" title="내 위치로 이동" disabled={locating} onClick={locate}>
                                    <LocateFixed className="size-4" aria-hidden="true" />
                                </button>
                            </div>
                        </div>
                    )}
                    <section className="min-w-0 border-t border-line lg:col-end-3 lg:border-t-0 lg:border-l" aria-label="장소 목록">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                            <div>
                                <h2 className="font-semibold">{ready ? '지도에 보이는 장소' : '검색 결과'} {!loading && <span className="text-sm font-normal tabular-nums text-muted">{visible.length}</span>}</h2>
                                {status && !loading && <p role="status" className="mt-1 text-xs text-muted">{status}</p>}
                            </div>
                            {authenticated && <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={savedOnly} onChange={event => setSavedOnly(event.target.checked)} />저장한 장소만</label>}
                        </div>
                        {loading ? <LoadingSkeleton label="장소 검색 중" count={5} className="p-2" /> : (
                        <ul className="divide-y divide-line lg:max-h-[570px] lg:overflow-auto">
                            {visible.map(({ place, distance_m }) => <li key={place.id} className={`flex items-center border-l-2 ${activePlaceId === place.id ? 'border-green bg-light' : 'border-transparent'}`}>
                                <button type="button" aria-pressed={activePlaceId === place.id}
                                    className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left hover:bg-bg"
                                    onClick={() => ready ? setActivePlaceId(place.id) : openDetails(place)}>
                                    <PlaceCategoryIcon {...catalogPlaceMarker(place)} />
                                    <span className="min-w-0">
                                        <span className="block break-words font-semibold">{place.name}</span>
                                        <span className="block text-sm text-muted">{placeCategoryLabel(place.category)}{distance_m !== null && ' · ' + Math.round(distance_m) + 'm'}{saved.includes(place.id) && authenticated && ' · 저장됨'}</span>
                                    </span>
                                </button>
                                {ready && (
                                                                        <button type="button" aria-haspopup="dialog" aria-label={place.name + ' 상세 보기'} title="상세 보기"
                                        className="mr-2 grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-bg hover:text-ink"
                                        onClick={() => openDetails(place)}>
                                        <ChevronRight className="size-5" aria-hidden="true" />
                                    </button>
                                )}
                            </li>)}
                        </ul>)}
                        {!visible.length && !loading && !error && (
                            <div className="grid justify-items-center gap-2 px-6 py-10 text-center text-sm text-muted">
                                <MapPin className="size-6" aria-hidden="true" />
                                <p className="font-medium text-ink">{ready ? '지도에 표시된 장소가 없습니다.' : '검색 결과가 없습니다.'}</p>
                                {ready && <p>지도를 이동한 뒤 ‘지금 위치 조회’를 누르거나 검색 조건을 바꿔 보세요.</p>}
                            </div>
                        )}
                    </section>
                </div>
            </main>
            <Modal open={Boolean(selected)} onClose={() => setSelected(undefined)} labelledBy="catalog-place-title">
                {selected && <>
                    <ModalHead id="catalog-place-title" title={selected.name}
                        onClose={() => setSelected(undefined)}
                        subtitle={<span className="flex items-center gap-2"><PlaceCategoryIcon {...catalogPlaceMarker(selected)} />{placeCategoryLabel(selected.category)}{selected.local_name && ' · ' + selected.local_name}</span>} />
                    <div className="grid gap-5 p-5 sm:p-6">
                        <dl className="grid gap-4 text-sm">
                            {([
                                ['소개', selected.description],
                                ['주소', selected.address],
                                ['영업 정보', selected.hours],
                                ...categoryPlaceFields(selected.category).map(([key, label]) => [label, catalogDetailText(selected.category_details, key)] as const),
                            ] as const).filter(([, value]) => value).map(([label, value]) => (
                                <div key={label}>
                                    <dt className="mb-1 font-semibold">{label}</dt>
                                    <dd className="whitespace-pre-line break-words text-muted">{value}</dd>
                                </div>
                            ))}
                        </dl>
                        {hasCatalogMenu(selected.category) && <PlaceMenu details={selected.category_details} />}
                        <div className="flex flex-wrap gap-2">
                            <a className="btn btn-outline" href={gmaps(selected.lat !== null && selected.lng !== null ? `${selected.lat},${selected.lng}` : selected.local_name || selected.name)} target="_blank" rel="noreferrer">지도 열기 ↗</a>
                            {safeURL(selected.website) && <a className="btn btn-outline" href={safeURL(selected.website)} target="_blank" rel="noreferrer">공식 사이트 ↗</a>}
                            {authenticated && <button type="button" className="btn btn-outline" disabled={saving} onClick={() => void toggleSaved(selected)}><Bookmark className="size-4" aria-hidden="true" />{saved.includes(selected.id) ? '저장 취소' : '장소 저장'}</button>}
                        </div>
                        {days.length > 0 ? <form className="grid gap-2 sm:grid-cols-2" onSubmit={addSelected}>
                            {fixedDay ? <p className="text-sm text-muted sm:col-span-2">{targetTrip?.title} · {fixedDay.title}</p> : <>
                            <label className="grid gap-1 text-sm">여행
                                <select className={field} value={tripId} onChange={event => { setTripId(event.target.value); setDayId(''); }}>
                                    {trips.filter(trip => trip.days.length).map(trip => <option key={trip.id} value={trip.id}>{trip.title}</option>)}
                                </select>
                            </label>
                            <label className="grid gap-1 text-sm">날짜
                                <select className={field} value={dayId || days[0].id} onChange={event => setDayId(event.target.value)}>
                                    {days.map((day, index) => <option key={day.id} value={day.id}>{index + 1}일차 {day.date} {day.title}</option>)}
                                </select>
                            </label>
                            </>}
                            <button className="btn btn-primary sm:col-span-2" disabled={selected.lat === null}>일정에 담기</button>
                            {selected.lat === null && <p className="text-sm text-muted sm:col-span-2">좌표 등록 후 일정에 담을 수 있습니다.</p>}
                        </form> : <p className="text-sm text-muted">여행 목록에서 날짜를 만든 뒤 일정을 담을 수 있습니다.</p>}
                        {detailMessage && <p role={detailMessage.error ? 'alert' : 'status'} className={detailMessage.error ? 'text-danger' : 'text-accent-ink'}>{detailMessage.text}</p>}
                    </div>
                </>}
            </Modal>
        </>
    );
}

function PlaceMenu({ details }: { details: CatalogPlace['category_details'] }) {
    const items = catalogMenu(details);
    if (!items.length) return null;
    return <section aria-label="메뉴" className="grid gap-3">
        <h3 className="font-semibold">메뉴</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
            {items.map((item, index) => {
                const photo = catalogMenuPhoto(item.photo);
                return <li key={index} className="flex min-w-0 items-center gap-3 rounded-lg border border-line p-2.5">
                    {photo && <img src={photo} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-16 shrink-0 rounded-md object-cover" />}
                    <div className="min-w-0 break-words text-sm">
                        <p className="font-semibold">{item.name}</p>
                        {item.price && <p className="text-muted">{item.price}</p>}
                    </div>
                </li>;
            })}
        </ul>
    </section>;
}

function isPlaceInViewport(place: CatalogPlace, { south, north, west, east }: Bounds) {
    const { lat, lng } = place;
    if (lat === null || lng === null || lat < south || lat > north) return false;
    return west <= east ? lng >= west && lng <= east : lng >= west || lng <= east;
}

function currentLocation(): Promise<google.maps.LatLngLiteral> {
    if (!navigator.geolocation) return Promise.reject(new Error('기기에서 현재 위치를 지원하지 않습니다.'));
    return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
        ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
        () => reject(new Error('기기의 위치 권한을 확인해 주세요.')),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    ));
}

function visibleFirstPin(results: PlaceResult[]) {
    const place = results.find(item => item.place.lat !== null && item.place.lng !== null)?.place;
    return place && place.lat !== null && place.lng !== null ? { lat: place.lat, lng: place.lng } : undefined;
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
