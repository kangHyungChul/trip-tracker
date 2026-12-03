import { useState } from 'react';
import type { LatLng } from '../lib/placeLookup';
import { PlaceCategoryOptions } from './PlaceCategoryOptions';
import type { CandidateCategory } from '../types';
import { PlaceLocator } from './PlaceLocator';
import { PlacePositionMap } from './PlacePositionMap';

interface Props {
    initial?: { name: string; category: CandidateCategory; lat: number | null; lng: number | null; address?: string };
    bias?: LatLng | null;
    showAddress?: boolean;
    mapIcon?: { category: CandidateCategory; color?: string };
    onLocated?: () => void;
    onCategoryChange?: (category: CandidateCategory) => void;
}

export function PlaceRegistrationFields({ initial, bias, showAddress, mapIcon, onLocated, onCategoryChange }: Props) {
    const [name, setName] = useState(initial?.name ?? '');
    const [address, setAddress] = useState(initial?.address ?? '');
    const [category, setCategory] = useState<CandidateCategory>(initial?.category ?? 'sightseeing');
    const [lat, setLat] = useState(initial?.lat?.toString() ?? '');
    const [lng, setLng] = useState(initial?.lng?.toString() ?? '');
    const field = 'w-full min-w-0 rounded-lg border border-line bg-paper px-3 py-2 text-sm';
    const label = 'grid min-w-0 gap-1.5 text-sm font-medium';
    const latitude = lat.trim() ? Number(lat) : null;
    const longitude = lng.trim() ? Number(lng) : null;
    const position = latitude !== null && longitude !== null && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
        ? { lat: latitude, lng: longitude } : null;

    function selectPosition(place: LatLng) {
        setLat(String(place.lat));
        setLng(String(place.lng));
        onLocated?.();
    }

    return (
        <div className="grid gap-3">
            <PlacePositionMap position={position} bias={bias} icon={mapIcon ?? { category }} onSelect={selectPosition} />
            <PlaceLocator lat={latitude} lng={longitude} bias={bias} query={name}
                onFound={place => {
                    selectPosition(place);
                    setName(value => value.trim() ? value : place.name.slice(0, 250));
                    setAddress(value => value.trim() ? value : place.address.slice(0, 500));
                }} />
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
            <details className="text-sm">
                <summary className="cursor-pointer font-medium text-muted">좌표 직접 입력</summary>
                <div className="mt-2 grid grid-cols-2 gap-3">
                    <label className={label}>위도<input className={field} name="lat" type="number" step="any" min={-90} max={90} value={lat} onChange={event => setLat(event.target.value)} /></label>
                    <label className={label}>경도<input className={field} name="lng" type="number" step="any" min={-180} max={180} value={lng} onChange={event => setLng(event.target.value)} /></label>
                </div>
            </details>
        </div>
    );
}

