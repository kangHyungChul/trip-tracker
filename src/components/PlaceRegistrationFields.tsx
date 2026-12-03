import { useState } from 'react';
import type { LatLng } from '../lib/placeLookup';
import { PLACE_CATEGORIES, placeCategoryGroup } from '../lib/placeCategories';
import type { CandidateCategory } from '../types';
import { PlaceLocator } from './PlaceLocator';

interface Props {
    initial?: { name: string; category: CandidateCategory; lat: number | null; lng: number | null; address?: string };
    bias?: LatLng | null;
    showAddress?: boolean;
    onLocated?: () => void;
    onCategoryChange?: (category: CandidateCategory) => void;
}

export function PlaceRegistrationFields({ initial, bias, showAddress, onLocated, onCategoryChange }: Props) {
    const [name, setName] = useState(initial?.name ?? '');
    const [address, setAddress] = useState(initial?.address ?? '');
    const [lat, setLat] = useState(initial?.lat?.toString() ?? '');
    const [lng, setLng] = useState(initial?.lng?.toString() ?? '');
    const field = 'w-full min-w-0 rounded-lg border border-line bg-paper px-3 py-2 text-sm';
    const originalGroup = initial && placeCategoryGroup(initial.category);
    const label = 'grid min-w-0 gap-1.5 text-sm font-medium';

    return (
        <div className="grid gap-3">
            <PlaceLocator lat={lat.trim() ? Number(lat) : null} lng={lng.trim() ? Number(lng) : null} bias={bias} query={name}
                onFound={place => {
                    setLat(String(place.lat));
                    setLng(String(place.lng));
                    setName(value => value.trim() ? value : place.name.slice(0, 250));
                    setAddress(value => value.trim() ? value : place.address.slice(0, 500));
                    onLocated?.();
                }} />
            <div className="grid gap-3 sm:grid-cols-2">
                <label className={label}>장소 이름
                    <input className={field} name="name" value={name} onChange={event => setName(event.target.value)} maxLength={250} required />
                </label>
                <label className={label}>카테고리
                    <select className={field} name="category" defaultValue={initial?.category ?? 'sightseeing'} onChange={event => onCategoryChange?.(event.target.value as CandidateCategory)}>
                                                {PLACE_CATEGORIES.map(group => (
                            <option key={group.key} value={initial && originalGroup?.key === group.key ? initial.category : group.key}>{group.label}</option>
                        ))}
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

