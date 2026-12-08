import { Disclosure, ExternalLink } from './common';
import { catalogPlaceMapsUrl, type PlaceDraft } from '../lib/placeCatalog';
import { CatalogRegionFilters } from './CatalogRegionFilters';
import { catalogRegionOf } from '../lib/catalogRegions';
import { DEFAULT_ICON_COLOR } from '../lib/iconColors';
import { useState } from 'react';
import { catalogDetailText, catalogMenu, categoryPlaceFields, hasCatalogMenu } from '../lib/catalogDetails';
import { CatalogMenuFields } from './CatalogMenuFields';
import { PlaceRegistrationFields } from './PlaceRegistrationFields';
import { PlaceIconPicker } from './PlaceIconPicker';
import type { LatLng } from '../lib/coordinates';

export function CatalogPlaceFields({ place, bias, onChange }: {
    place: Omit<PlaceDraft, 'id'>;
    bias?: LatLng;
    onChange: () => void;
}) {
    const [category, setCategory] = useState(place.category);
    const [icon, setIcon] = useState(place.icon ?? undefined);
    const [color, setColor] = useState(place.icon_color ?? undefined);
    const [region, setRegion] = useState(() => {
        const current = catalogRegionOf(place);
        return { region: current.region === 'other' ? '' : current.region,
            area: place.area_id?.split(':').at(-1) ?? (current.area === 'other' ? '' : current.area) };
    });
    const fields = categoryPlaceFields(category);

    return <>
        <PlaceRegistrationFields initial={place} bias={bias} showAddress mapIcon={{ category: icon ?? category, color: color ?? DEFAULT_ICON_COLOR }}
            onLocated={onChange} onCategoryChange={setCategory}
            mapActions={place.name.trim() && <div><ExternalLink href={catalogPlaceMapsUrl(place)} className="btn btn-primary btn-sm">
                Google 지도에서 장소 열기
            </ExternalLink></div>}
            regionFields={<CatalogRegionFilters assignment value={region} onChange={value => { setRegion(value); onChange(); }} />} />
        <Disclosure title="지도 아이콘">
            <div className="mt-3">
                <PlaceIconPicker value={icon ?? category} color={color}
                    onChange={value => { setIcon(value); onChange(); }}
                    onColorChange={value => { setColor(value); onChange(); }}
                    onColorReset={() => { setColor(undefined); onChange(); }} />
                <button type="button" className="btn btn-outline btn-sm" onClick={() => {
                    setIcon(undefined);
                    onChange();
                }}>카테고리 기본 아이콘 사용</button>
            </div>
        </Disclosure>
        <input type="hidden" name="icon" value={icon ?? ''} />
        <input type="hidden" name="icon_color" value={color ?? ''} />
        {fields.length > 0 && <Disclosure title="카테고리 상세 정보">
            <div key={category} className="mt-3 grid gap-3 sm:grid-cols-2">
                {fields.map(([key, label]) => (
                    <label key={key} className="grid gap-1.5 text-sm font-medium">{label}
                        <input name={'detail_' + key} maxLength={500} defaultValue={catalogDetailText(place.category_details, key) ?? ''} />
                    </label>
                ))}
            </div>
            {hasCatalogMenu(category) && <CatalogMenuFields initial={catalogMenu(place.category_details)} onChange={onChange} />}
        </Disclosure>}
    </>;
}
