import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AdvancedMarker, Map, useMap, type MapCameraChangedEvent } from '@vis.gl/react-google-maps';
import { AppHeader } from '../components/AppHeader';
import { useMaps, useMapsReady } from '../hooks/useMaps';
import { errorMessage } from '../lib/errors';
import { safeURL } from '../lib/links';
import { getMemberClient, memberAuthConfigured } from '../lib/memberAuth';
import { addCatalogPlaceToTrip, findCatalogPlaces, type CatalogPlace, type PlaceResult, type SearchArea } from '../lib/placeCatalog';
import { STOP_ICON_LABELS } from '../lib/stopIcons';
import { readAllTrips } from '../lib/tripStore';

type Bounds = Extract<SearchArea, { south: number }>;
const distances = [100, 300, 500, 1000];

export function PlacesPage({ initialTripId, initialDayId }: { initialTripId?: string; initialDayId?: string }) {
    const ready = useMapsReady();
    const { config } = useMaps();
    const bounds = useRef<Bounds>(undefined);
    const sequence = useRef(0);
    const [initialized, setInitialized] = useState(false);
    const [nearbyArea, setNearbyArea] = useState<{ lat: number; lng: number; radius: number }>();
    const [mode, setMode] = useState<'map' | 'nearby'>('map');
    const [keyword, setKeyword] = useState('');
    const [category, setCategory] = useState('');
    const [radius, setRadius] = useState(500);
    const [places, setPlaces] = useState<PlaceResult[]>([]);
    const [selected, setSelected] = useState<CatalogPlace>();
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
    const days = trips.find(trip => trip.id === tripId)?.days ?? [];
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

    const visible = authenticated && savedOnly ? places.filter(result => saved.includes(result.place.id)) : places;

    async function search(event: FormEvent, useMapCenter = false) {
        event.preventDefault();
        const request = ++sequence.current;
        setLoading(true);
        setError('');
        setStatus('');
        try {
            let area: SearchArea | undefined = bounds.current;
            if (mode === 'nearby') {
                let point: { lat: number; lng: number };
                if (useMapCenter && bounds.current) {
                    const { south, north, east, west } = bounds.current;
                    point = { lat: (south + north) / 2, lng: ((west + ((east - west + 360) % 360) / 2 + 540) % 360) - 180 };
                } else {
                    if (!navigator.geolocation) throw new Error('기기에서 현재 위치를 지원하지 않습니다.');
                    point = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
                        ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
                        () => reject(new Error('현재 위치를 확인하지 못했습니다. 지도 중심에서 검색할 수 있습니다.')),
                        { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
                    ));
                }
                area = { center_lat: point.lat, center_lng: point.lng, radius_m: radius };
            }
            const results = await findCatalogPlaces(keyword, category, area);
            if (request !== sequence.current) return;
            setPlaces(results);
            setInitialized(true);
            setNearbyArea(area && 'center_lat' in area
                ? { lat: area.center_lat, lng: area.center_lng, radius: area.radius_m }
                : undefined);
            setSelected(undefined);
            if (mode === 'nearby') setStatus((useMapCenter ? '지도 중심' : '현재 위치') + '에서 반경 ' + radius + 'm · 직선거리');
        } catch (problem) {
            if (request === sequence.current) setError(errorMessage(problem, '장소를 검색하지 못했습니다.'));
        } finally {
            if (request === sequence.current) setLoading(false);
        }
    }

    async function toggleSaved(place: CatalogPlace) {
        if (!memberId) return;
        setSaving(true);
        setError('');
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
            setError(errorMessage(problem, '장소를 저장하지 못했습니다.'));
        } finally {
            setSaving(false);
        }
    }

    function addSelected(event: FormEvent) {
        event.preventDefault();
        if (!selected) return;
        try {
            addCatalogPlaceToTrip(selected, tripId, dayId || days[0]?.id || '');
            setError('');
            setStatus(selected.name + '을(를) 일정에 담았습니다.');
        } catch (problem) {
            setError(errorMessage(problem, '일정에 담지 못했습니다.'));
        }
    }

    return (
        <>
            <AppHeader><a href={initialTripId ? `#/trip/${initialTripId}` : '#/'} className="btn btn-ghost h-10 text-[14px] max-phone:h-9 max-phone:text-[12px]">{initialTripId ? '일정으로' : '여행 목록'}</a><a href="#/account" className="btn btn-ghost h-10 text-[14px] max-phone:h-9 max-phone:text-[12px]">내 계정</a></AppHeader>
            <main className="mx-auto max-w-[1240px] px-5 py-6">
                <h1 className="mb-4 text-2xl font-semibold">장소 탐색</h1>
                {!memberAuthConfigured && <p role="alert">장소 데이터 연결 설정이 필요합니다.</p>}
                <form onSubmit={search} className="mb-4 grid gap-3">
                    <div className="flex flex-wrap gap-2">
                        <button type="button" aria-pressed={mode === 'map'} className={mode === 'map' ? 'btn btn-primary' : 'btn btn-outline'} onClick={() => setMode('map')}>지도 영역</button>
                        <button type="button" aria-pressed={mode === 'nearby'} className={mode === 'nearby' ? 'btn btn-primary' : 'btn btn-outline'} onClick={() => setMode('nearby')}>내 주변</button>
                        {authenticated && <label className="inline-flex items-center gap-2"><input type="checkbox" checked={savedOnly} onChange={event => setSavedOnly(event.target.checked)} />저장한 장소만</label>}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-[2fr_1fr_auto]">
                        <input className={field} aria-label="장소 검색" placeholder="장소 이름·현지어·주소 검색" value={keyword} onChange={event => setKeyword(event.target.value)} />
                        <select className={field} aria-label="카테고리" value={category} onChange={event => setCategory(event.target.value)}>
                            <option value="">전체 카테고리</option>
                            {Object.entries(STOP_ICON_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                        <button className="btn btn-primary" disabled={!memberAuthConfigured || loading}>{mode === 'nearby' ? '내 주변 검색' : ready ? '이 지역 검색' : '장소 검색'}</button>
                    </div>
                    {mode === 'nearby' && <div className="flex flex-wrap gap-2">
                        {distances.map(value => <button key={value} type="button" aria-pressed={radius === value} className={radius === value ? 'btn btn-soft' : 'btn btn-outline'} onClick={() => setRadius(value)}>{value === 1000 ? '1km' : value + 'm'}</button>)}
                        {ready && <button type="button" className="btn btn-outline" disabled={loading} onClick={event => void search(event, true)}>지도 중심에서 검색</button>}
                    </div>}
                </form>
                {error && <p role="alert" className="mb-3">{error}</p>}
                {(status || loading) && <p role="status" className="mb-3">{loading ? '장소 검색 중…' : status}</p>}
                <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                    {ready && (initialized || !memberAuthConfigured) && (
                        <div className="h-[340px] overflow-hidden rounded-xl border border-line lg:h-[580px]">
                            <Map mapId={config.mapId || 'DEMO_MAP_ID'} defaultZoom={12}
                                defaultCenter={firstPin}
                                onBoundsChanged={(event: MapCameraChangedEvent) => { bounds.current = event.detail.bounds; }}>
                                <NearbyCircle area={nearbyArea} />
                                {visible.map(({ place }) => place.lat !== null && place.lng !== null && (
                                    <AdvancedMarker key={place.id} position={{ lat: place.lat, lng: place.lng }} title={place.name} onClick={() => setSelected(place)} />
                                ))}
                            </Map>
                        </div>
                    )}
                    <section className="grid content-start gap-3">
                        {selected && <article className="grid gap-3 rounded-xl border border-line bg-paper p-4">
                            <h2 className="text-lg font-semibold">{selected.name}</h2>
                            {selected.local_name && <p className="text-sm text-muted">{selected.local_name}</p>}
                            {selected.description && <p>{selected.description}</p>}
                            {selected.address && <p>{selected.address}</p>}
                            {selected.hours && <p>{selected.hours}</p>}
                            {safeURL(selected.website) && <a href={safeURL(selected.website)} target="_blank" rel="noreferrer">공식 사이트 ↗</a>}
                            {authenticated && <button type="button" className="btn btn-outline" disabled={saving} onClick={() => void toggleSaved(selected)}>{saved.includes(selected.id) ? '저장 취소' : '장소 저장'}</button>}
                            {days.length > 0 ? <form className="grid gap-2" onSubmit={addSelected}>
                                <select className={field} aria-label="담을 여행" value={tripId} onChange={event => { setTripId(event.target.value); setDayId(''); }}>
                                    {trips.filter(trip => trip.days.length).map(trip => <option key={trip.id} value={trip.id}>{trip.title}</option>)}
                                </select>
                                <select className={field} aria-label="담을 날짜" value={dayId || days[0].id} onChange={event => setDayId(event.target.value)}>
                                    {days.map((day, index) => <option key={day.id} value={day.id}>{index + 1}일차 {day.date} {day.title}</option>)}
                                </select>
                                <button className="btn btn-primary" disabled={selected.lat === null}>일정에 담기</button>
                                {selected.lat === null && <p className="text-sm text-muted">좌표 등록 후 일정에 담을 수 있습니다.</p>}
                            </form> : <p className="text-sm text-muted">여행 목록에서 날짜를 만든 뒤 일정을 담을 수 있습니다.</p>}
                        </article>}
                        <ul className="grid gap-2 lg:max-h-[580px] lg:overflow-auto">
                            {visible.map(({ place, distance_m }) => <li key={place.id}>
                                <button type="button" aria-pressed={selected?.id === place.id}
                                    className={`w-full rounded-lg border px-3 py-2 text-left ${selected?.id === place.id ? 'border-green bg-green/10' : 'border-line bg-paper'}`}
                                    onClick={() => setSelected(place)}>
                                    <span className="block font-semibold">{place.name}</span>
                                    <span className="text-sm text-muted">{STOP_ICON_LABELS[place.category]}{distance_m !== null && ' · ' + Math.round(distance_m) + 'm'}{saved.includes(place.id) && authenticated && ' · 저장됨'}</span>
                                </button>
                            </li>)}
                        </ul>
                        {!visible.length && !loading && !error && <p className="text-sm text-muted">조건에 맞는 장소가 없습니다.</p>}
                    </section>
                </div>
            </main>
        </>
    );
}


function visibleFirstPin(results: PlaceResult[]) {
    const place = results.find(item => item.place.lat !== null && item.place.lng !== null)?.place;
    return { lat: place?.lat ?? 37.5665, lng: place?.lng ?? 126.978 };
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
