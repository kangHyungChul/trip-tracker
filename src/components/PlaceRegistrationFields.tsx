import type { LatLng } from '../lib/coordinates';
import { parseCoordinateFields } from '../lib/coordinates';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { lookupMapPlace } from '../lib/placeLookup';
import { PlaceCategoryOptions } from './PlaceCategoryOptions';
import type { CandidateCategory } from '../types';
import { PlaceLocator } from './PlaceLocator';
import { PlacePositionMap } from './PlacePositionMap';

interface Props {
    initial?: { name: string; category: CandidateCategory; lat: number | null; lng: number | null; address?: string };
    bias?: LatLng | null;
    showAddress?: boolean;
    regionFields?: ReactNode;
    mapIcon?: { category: CandidateCategory; color?: string };
    onLocated?: () => void;
    onCategoryChange?: (category: CandidateCategory) => void;
}

export function PlaceRegistrationFields({ initial, bias, showAddress, regionFields, mapIcon, onLocated, onCategoryChange }: Props) {
    const [name, setName] = useState(initial?.name ?? '');
    const [address, setAddress] = useState(initial?.address ?? '');
    const [category, setCategory] = useState<CandidateCategory>(initial?.category ?? 'sightseeing');
    const [lat, setLat] = useState(initial?.lat?.toString() ?? '');
    const [lng, setLng] = useState(initial?.lng?.toString() ?? '');
    const [mapStatus, setMapStatus] = useState<{ loading: boolean; message: string }>();
    const mapRequest = useRef(0);
    useEffect(() => () => { mapRequest.current += 1; }, []);
    const field = 'place-field min-w-0 text-sm';
    const label = 'place-field-label';
    const latitude = lat.trim() ? Number(lat) : null;
    const longitude = lng.trim() ? Number(lng) : null;
    const position = parseCoordinateFields(lat, lng);

    function selectPosition(place: LatLng) {
        setLat(String(place.lat));
        setLng(String(place.lng));
        onLocated?.();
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
            setAddress(place.address.slice(0, 500));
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
            <div className="grid gap-3 sm:grid-cols-2">
                <label className={label}>장소 이름
                    <input className={field} name="name" value={name} onChange={event => setName(event.target.value)} maxLength={250} required />
                </label>
                <label className={label}>카테고리
                    <select className={field} name="category" value={category} onChange={event => {
                        const value = event.target.value as CandidateCategory;
                        setCategory(value);
                        onCategoryChange?.(value);
                    }}>
                        <PlaceCategoryOptions existing={initial?.category} />
                    </select>
                </label>
            </div>
            {showAddress ? <label className={label}>주소
                <input className={field} name="address" value={address} onChange={event => setAddress(event.target.value)} maxLength={500} />
            </label> : <input type="hidden" name="address" value={address} />}
            {regionFields}
            <section aria-label="지도 위치" className="grid min-w-0 gap-3 rounded-xl border border-line bg-bg/50 p-3">
                <h3 className="text-sm font-semibold">지도 위치</h3>
                <PlacePositionMap position={position} bias={bias} icon={mapIcon ?? { category }} onSelect={selectMapPlace} />
                {mapStatus && <p role="status" className="text-sm text-muted">{mapStatus.message}</p>}
                {mapStatus?.loading && <input type="hidden" name="location_pending" value="1" />}
                <PlaceLocator lat={latitude} lng={longitude} bias={bias} query={name}
                    onFound={place => {
                        ++mapRequest.current;
                        setMapStatus(undefined);
                        selectPosition(place);
                        setName(value => value.trim() ? value : place.name.slice(0, 250));
                        setAddress(value => value.trim() ? value : place.address.slice(0, 500));
                    }} />
            </section>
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

