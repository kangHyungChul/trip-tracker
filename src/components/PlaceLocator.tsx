import type { LatLng } from '../lib/coordinates';
// 장소 등록과 일정 편집에서 공유하는 위치 검색.

import { errorMessage } from '../lib/errors';
import { useId, useState } from 'react';
import { MapPin, MapPinOff } from 'lucide-react';
import { gmaps } from '../lib/links';
import { addressNear, type FoundPlace } from '../lib/placeLookup';
import { findGoogleRegistrationPlaces, findRegistrationPlaces } from '../lib/registrationPlaceLookup';
import { ExternalLink } from './common';

interface PlaceLocatorProps {
    /** 현재 좌표 (아직 없으면 null) */
    lat: number | null;
    lng: number | null;
    /** 위치를 찾았을 때 호출 */
    onFound: (place: FoundPlace) => void;
    /** 이 근처 결과를 우선 검색 (예: 그날 첫 장소) */
    bias?: LatLng | null;
    /** 입력칸 라벨 */
    label?: string;
    query?: string;
    localQuery?: string;
    /** 주소도 받아오기 (장소 관리 화면) */
    withAddress?: boolean;
    embedded?: boolean;
}

export function PlaceLocator({ lat, lng, onFound, bias, query, localQuery, withAddress, embedded, label = '구글지도 URL 또는 장소 이름' }: PlaceLocatorProps) {
    const inputId = useId();
    const [input, setInput] = useState('');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
    const [choices, setChoices] = useState<{ places: (FoundPlace & { localName?: string })[]; keyword: string; fallback?: string; googleMapsUrl?: string; source: 'catalog' | 'google' }>();
    const [addressTarget, setAddressTarget] = useState<FoundPlace>();

    function selectPlace(place: FoundPlace, fromLink = false) {
        const addressName = place.name || query?.trim();
        onFound(place);
        setChoices(undefined);
        setAddressTarget(fromLink && withAddress && addressName ? { ...place, name: addressName } : undefined);
        setMessage({ text: `위치를 가져왔습니다${place.name ? ` · ${place.name}` : ''}`, ok: true });
        setInput('');
    }

    async function searchGoogle(keyword: string, fallback?: string, googleMapsUrl?: string) {
        const results = await findGoogleRegistrationPlaces(keyword, fallback, bias);
        const places = googleMapsUrl ? results.map(place => ({ ...place, googleMapsUrl })) : results;
        if (!places.length) throw new Error('장소를 찾지 못했습니다. 지역명을 함께 입력하거나 지도 링크를 붙여넣어 보세요.');
        if (places.length === 1) selectPlace(places[0]);
        else setChoices({ places, keyword, fallback, source: 'google' });
    }

    async function run(action: () => Promise<void>) {
        if (busy) return;
        setBusy(true);
        setMessage(null);
        try {
            await action();
        } catch (error) {
            setMessage({ text: errorMessage(error), ok: false });
        } finally {
            setBusy(false);
        }
    }

    const locate = () => run(async () => {
        const search = input.trim() || query?.trim() || '';
        if (!search) return;
        setChoices(undefined);
        setAddressTarget(undefined);
        const result = await findRegistrationPlaces(search, search === query?.trim() ? localQuery : undefined, bias);
        if (result.kind === 'match') selectPlace(result.place, result.fromLink);
        if (result.kind === 'choices') setChoices({ ...result, source: 'catalog' });
        if (result.kind === 'google') await searchGoogle(result.keyword, result.fallback, result.googleMapsUrl);
    });

    const hasCoords = lat !== null && lng !== null;
    return (
        <div className={embedded ? 'min-w-0' : 'mb-5 rounded-xl border border-line bg-bg p-3.5'}>
            <div className="field mb-2">
                <label htmlFor={inputId}>{label}</label>
                <div className="mt-[5px] flex gap-2">
                    <input id={inputId}
                        className="mt-0 min-w-0 flex-1"
                        value={input}
                        disabled={busy}
                        placeholder={query || 'https://maps.app.goo.gl/… 또는 가게 이름'}
                        onChange={event => {
                            setInput(event.target.value);
                            setChoices(undefined);
                            setAddressTarget(undefined);
                            setMessage(null);
                        }}
                        // 폼 안에서 Enter 를 누르면 저장이 아니라 위치 가져오기를 실행합니다.
                        onKeyDown={event => {
                            if (event.key === 'Enter') {
                                event.preventDefault();
                                void locate();
                            }
                        }}
                    />
                    <button type="button" className="btn btn-outline shrink-0" onClick={() => void locate()} disabled={busy || !(input.trim() || query?.trim())}>
                        {busy ? '찾는 중…' : '위치 가져오기'}
                    </button>
                </div>
            </div>
            <p className="m-0 text-xs text-muted">
                구글지도 앱·웹에서 장소를 연 뒤 <b>공유 → 링크 복사</b> 또는 주소창 URL을 붙여넣으세요.
            </p>
            {choices && <div className="mt-3 grid gap-2">
                <p role="status" className="text-sm font-semibold">{choices.source === 'catalog' ? '등록된 장소' : 'Google 지도 검색 결과'} · {choices.places.length}곳</p>
                <ul className="max-h-60 overflow-y-auto rounded-lg border border-line bg-paper">
                    {choices.places.map((place, index) => <li key={index} className="border-b border-line last:border-0">
                        <button type="button" className="grid min-h-11 w-full gap-0.5 px-3 py-2 text-left hover:bg-bg" disabled={busy} onClick={() => selectPlace(place)}>
                            <span className="text-sm font-semibold">{place.name || '이름 없는 장소'}</span>
                            {place.localName && place.localName !== place.name && <span className="text-xs text-muted">{place.localName}</span>}
                            <span className="text-xs text-muted">{place.address || `${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}`}</span>
                        </button>
                    </li>)}
                </ul>
                {choices.source === 'catalog' && <button type="button" className="btn btn-outline justify-self-start" disabled={busy}
                    onClick={() => void run(() => searchGoogle(choices.keyword, choices.fallback, choices.googleMapsUrl))}>Google 지도에서 더 찾기</button>}
            </div>}
            {addressTarget && addressTarget.lat === lat && addressTarget.lng === lng && <button type="button" className="btn btn-outline mt-2" disabled={busy}
                onClick={() => void run(async () => {
                    const address = await addressNear(addressTarget.name, addressTarget);
                    if (!address) throw new Error('링크 위치의 주소를 찾지 못했습니다.');
                    selectPlace({ ...addressTarget, address });
                })}>주소 가져오기</button>}
            {message && <p role="status" className={`mt-1.5 mb-0 text-xs ${message.ok ? 'text-primary-ink' : 'text-danger'}`}>{message.text}</p>}
            <p className={`mb-0 text-xs ${embedded ? 'mt-3 border-t border-line pt-2.5' : 'mt-1.5'}`} aria-live="polite">
                {hasCoords ? (
                    <>
                        <MapPin className="icon mr-1 text-primary-ink" />현재 위치 {lat.toFixed(5)}, {lng.toFixed(5)} ·{' '}
                        {/* 좌표를 구글지도에서 열어 맞는 위치인지 확인할 수 있게 합니다. (↗ 아이콘은 ExternalLink 가 붙임) */}
                        <ExternalLink href={gmaps(`${lat},${lng}`)} className="text-primary-ink">
                            현재 핀 위치 확인
                        </ExternalLink>
                    </>
                ) : (
                    <span className={embedded ? 'text-muted' : 'text-danger'}>
                        <MapPinOff className="icon mr-1" />아직 위치가 없습니다.
                    </span>
                )}
            </p>
        </div>
    );
}
