import { getCatalogCategories, placeCategoryIcon } from '../lib/placeCategories';
import type { StopIcon } from '../lib/stopIcons';
import { useCatalogCategories } from '../hooks/useCatalogCategories';
import { MapPin } from 'lucide-react';
import type { LatLng } from '../lib/coordinates';
import { parseCoordinateFields } from '../lib/coordinates';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { lookupMapPlace } from '../lib/placeLookup';
import { PlaceCategoryOptions } from './PlaceCategoryOptions';
import type { CandidateCategory } from '../types';
import { PlaceLocator } from './PlaceLocator';
import { PlacePositionMap } from './PlacePositionMap';
import { placeMapsUrl } from '../lib/links';
import { ExternalLink } from './common';

interface Props {
    initial?: { name: string; category: CandidateCategory; lat: number | null; lng: number | null; address?: string };
    bias?: LatLng | null;
    showAddress?: boolean;
    regionFields?: ReactNode;
    catalogMapLink?: { url?: string | null; localName: string; website: string };
    mapIcon?: { category: StopIcon; color?: string };
    onLocated?: () => void;
    onCategoryChange?: (category: CandidateCategory) => void;
    reportMode?: 'new' | 'location';
    editMetadata?: boolean;
}

export function PlaceRegistrationFields({ initial, bias, showAddress, regionFields, catalogMapLink, mapIcon, onLocated, onCategoryChange, reportMode, editMetadata }: Props) {
    const groups = useCatalogCategories();
    const [name, setName] = useState(initial?.name ?? '');
    const [address, setAddress] = useState(initial?.address ?? '');
    const [category, setCategory] = useState<CandidateCategory | ''>(() => initial?.name ? initial.category : getCatalogCategories()[0]?.key ?? '');
    const [lat, setLat] = useState(initial?.lat?.toString() ?? '');
    const [lng, setLng] = useState(initial?.lng?.toString() ?? '');
    const [googleMapsUrl, setGoogleMapsUrl] = useState(catalogMapLink?.url ?? '');
    const [mapStatus, setMapStatus] = useState<{ loading: boolean; message: string }>();
    /** 주소를 받아오지 못했을 때의 안내 (주소는 직접 입력받지 않고 찾은 장소에서 가져옵니다) */
    const [addressNote, setAddressNote] = useState<string>();
    const mapRequest = useRef(0);
    useEffect(() => () => { mapRequest.current += 1; }, []);
    const field = 'place-field min-w-0 text-sm';
    const label = 'place-field-label';
    const latitude = lat.trim() ? Number(lat) : null;
    const longitude = lng.trim() ? Number(lng) : null;
    const position = parseCoordinateFields(lat, lng);

    function selectPosition(place: LatLng, url?: string) {
        if (url !== undefined || place.lat !== latitude || place.lng !== longitude) setGoogleMapsUrl(url ?? '');
        setLat(String(place.lat));
        setLng(String(place.lng));
        onLocated?.();
    }

    /** 찾은 장소(위치 가져오기·지도의 장소 이름)의 주소를 그대로 씁니다. */
    function applyAddress(value: string) {
        if (reportMode) {
            if (value) setAddress(value.slice(0, 500));
            return;
        }
        if (!showAddress) {
            // 주소를 보여 주지 않는 화면(일정·후보)은 비어 있을 때만 채웁니다.
            setAddress(current => current.trim() ? current : value.slice(0, 500));
            return;
        }
        setAddress(value.slice(0, 500));
        setAddressNote(value ? undefined : '주소를 자동으로 확인하지 못했습니다.');
    }

    async function selectMapPlace(point: LatLng | null, placeId: string | null) {
        const request = ++mapRequest.current;
        if (!placeId) {
            if (point) selectPosition(point);
            setMapStatus(undefined);
            return;
        }
        setMapStatus({ loading: true, message: 'Google 지도에서 장소 정보를 가져오는 중입니다.' });
        try {
            const place = await lookupMapPlace(placeId);
            if (request !== mapRequest.current) return;
            selectPosition(place);
            setName(place.name.slice(0, 250));
            applyAddress(place.address);
            setMapStatus({ loading: false, message: 'Google 지도에서 이름과 위치를 가져왔습니다.' });
        } catch {
            if (request !== mapRequest.current) return;
            if (point) selectPosition(point);
            setMapStatus({ loading: false, message: point
                ? '장소 상세 정보를 가져오지 못해 좌표를 선택했습니다. 장소 이름을 확인해 주세요.'
                : '장소 정보를 가져오지 못했습니다. 지도에서 다시 선택해 주세요.' });
        }
    }

    return (
        <div className="grid gap-3">
            {reportMode !== 'location' && <div className={reportMode ? 'grid gap-3' : 'grid gap-3 sm:grid-cols-2'}>
                <label className={label}>장소 이름
                    <input className={field} name="name" value={name} onChange={event => setName(event.target.value)} maxLength={250} required />
                </label>
                {!reportMode && <label className={label}>카테고리
                    <select className={field} name="category" required value={category} onChange={event => {
                        const value = event.target.value as CandidateCategory;
                        setCategory(value);
                        onCategoryChange?.(value);
                    }}>
                        <option value="" disabled>{groups.length ? '카테고리 선택' : '등록된 카테고리가 없습니다'}</option>
                        <PlaceCategoryOptions existing={initial?.category} />
                    </select>
                </label>}
            </div>}
            {!reportMode && !editMetadata && <input type="hidden" name="address" value={address} />}
            {regionFields}
            <section aria-label="지도 위치" className="grid min-w-0 gap-3 rounded-xl border border-line bg-paper p-3 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                        <MapPin className="size-4 text-primary-ink" aria-hidden="true" />지도 위치
                    </h3>
                    {catalogMapLink && name.trim() && <ExternalLink
                        href={placeMapsUrl({ name, localName: catalogMapLink.localName, address, url: googleMapsUrl || catalogMapLink.website })}
                        className="btn btn-outline btn-sm">
                        장소 열기<span className="sr-only"> (Google 지도, 새 창)</span>
                    </ExternalLink>}
                </div>
                {catalogMapLink && !editMetadata && <input type="hidden" name="google_maps_url" value={googleMapsUrl} />}
                <PlacePositionMap position={position} bias={bias} icon={mapIcon ?? { category: placeCategoryIcon(category || 'other') }} onSelect={selectMapPlace} />
                {mapStatus && <p role="status" className="text-sm text-muted">{mapStatus.message}</p>}
                {mapStatus?.loading && <input type="hidden" name="location_pending" value="1" />}
                <PlaceLocator lat={latitude} lng={longitude} bias={bias} query={name} withAddress embedded
                    onFound={place => {
                        ++mapRequest.current;
                        setMapStatus(undefined);
                        selectPosition(place, place.googleMapsUrl);
                        setName(value => value.trim() ? value : place.name.slice(0, 250));
                        if (place.address || place.lat !== latitude || place.lng !== longitude) applyAddress(place.address);
                    }} />
                {!reportMode && showAddress && !editMetadata && <div className="grid gap-0.5 text-sm" aria-live="polite">
                    <span className="font-semibold">주소</span>
                    <p className={address ? 'wrap-anywhere text-ink' : 'text-muted'}>{address || addressNote || '아직 주소가 없습니다.'}</p>
                </div>}
            </section>
            {(reportMode || editMetadata) && <label className={label}>주소 (선택)
                <input className={field} name="address" value={address} onChange={event => setAddress(event.target.value)} maxLength={500} />
            </label>}
            {editMetadata && <label className={label}>Google 지도 링크 (선택)
                <input className={field} name="google_maps_url" type="url" maxLength={2000} value={googleMapsUrl}
                    onChange={event => setGoogleMapsUrl(event.target.value)} />
            </label>}
            <details className="text-sm">
                <summary className="cursor-pointer font-medium text-muted">좌표 직접 입력</summary>
                <div className="mt-2 grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3">
                    <label className={label}>위도<input className={field} name="lat" type="number" step="any" min={-90} max={90} value={lat} onChange={event => setLat(event.target.value)} /></label>
                    <label className={label}>경도<input className={field} name="lng" type="number" step="any" min={-180} max={180} value={lng} onChange={event => setLng(event.target.value)} /></label>
                </div>
            </details>
        </div>
    );
}

