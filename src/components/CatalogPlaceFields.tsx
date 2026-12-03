import { useState } from 'react';
import type { PlaceDraft } from '../lib/placeCatalog';
import { categoryPlaceFields } from '../lib/catalogDetails';
import { PlaceRegistrationFields } from './PlaceRegistrationFields';
import { PlaceIconPicker } from './PlaceIconPicker';
import type { LatLng } from '../lib/placeLookup';

export function CatalogPlaceFields({ place, bias, onChange }: {
    place: Omit<PlaceDraft, 'id'>;
    bias?: LatLng;
    onChange: () => void;
}) {
    const [category, setCategory] = useState(place.category);
    const [icon, setIcon] = useState(place.icon ?? undefined);
    const [color, setColor] = useState(place.icon_color ?? undefined);
    const fields = categoryPlaceFields(category);

    return <>
        <PlaceRegistrationFields initial={place} bias={bias} showAddress mapIcon={{ category: icon ?? category, color }}
            onLocated={onChange} onCategoryChange={setCategory} />
        <details className="rounded-xl border border-line p-4">
            <summary className="cursor-pointer text-sm font-semibold">지도 아이콘</summary>
            <div className="mt-3">
                <PlaceIconPicker value={icon ?? category} color={color}
                    onChange={value => { setIcon(value); onChange(); }}
                    onColorChange={value => { setColor(value); onChange(); }}
                    onColorReset={() => { setColor(undefined); onChange(); }} />
                <button type="button" className="btn btn-outline btn-mini" onClick={() => {
                    setIcon(undefined);
                    onChange();
                }}>카테고리 기본 아이콘 사용</button>
            </div>
        </details>
        <input type="hidden" name="icon" value={icon ?? ''} />
        <input type="hidden" name="icon_color" value={color ?? ''} />
        {fields.length > 0 && <section aria-label="카테고리 상세 정보" className="rounded-xl border border-line p-4">
            <h3 className="text-sm font-semibold">카테고리 상세 정보 <span className="font-normal text-muted">선택</span></h3>
            <div key={category} className="mt-3 grid gap-3 sm:grid-cols-2">
                {fields.map(([key, label]) => (
                    <label key={key} className="grid gap-1.5 text-sm font-medium">{label}
                        <input name={'detail_' + key} maxLength={500} defaultValue={place.category_details?.[key] ?? ''} />
                    </label>
                ))}
            </div>
        </section>}
    </>;
}

