import { getCatalogCategories, placeCategoryIcon } from '../lib/placeCategories';
import { Disclosure } from './common';
import type { PlaceDraft } from '../lib/placeCatalog';
import { CatalogRegionFilters } from './CatalogRegionFilters';
import { catalogRegionOf } from '../lib/catalogRegions';
import { DEFAULT_ICON_COLOR } from '../lib/iconColors';
import { useState } from 'react';
import { catalogDetailText, catalogMenu, categoryPlaceFields, hasCatalogMenu } from '../lib/catalogDetails';
import { CatalogMenuFields } from './CatalogMenuFields';
import { PlaceRegistrationFields } from './PlaceRegistrationFields';
import { PlaceIconPicker } from './PlaceIconPicker';
import type { LatLng } from '../lib/coordinates';

export function CatalogPlaceFields({ place, bias, onChange, importReview = false, stagedMenuFiles }: {
    place: Omit<PlaceDraft, 'id'>;
    bias?: LatLng;
    onChange: () => void;
    importReview?: boolean;
    stagedMenuFiles?: readonly (File | undefined)[];
}) {
    const [category, setCategory] = useState(() => place.name ? place.category : getCatalogCategories()[0]?.key ?? place.category);
    const [icon, setIcon] = useState(place.icon ?? undefined);
    const [color, setColor] = useState(place.icon_color ?? undefined);
    const [region, setRegion] = useState(() => {
        if (importReview) return { region: place.region_id ?? '', area: place.area_id?.split(':').at(-1) ?? '' };
        const current = catalogRegionOf(place);
        return { region: current.region === 'other' ? '' : current.region,
            area: place.area_id?.split(':').at(-1) ?? (current.area === 'other' ? '' : current.area) };
    });
    const fields = categoryPlaceFields(category);

    return <>
        <PlaceRegistrationFields initial={place} bias={bias} showAddress editMetadata={importReview} mapIcon={{ category: icon ?? placeCategoryIcon(category), color: color ?? DEFAULT_ICON_COLOR }}
            onLocated={onChange} onCategoryChange={setCategory}
            catalogMapLink={{ url: place.google_maps_url, localName: place.local_name, website: place.website }}
            regionFields={<>
                <div className="grid gap-1.5">
                    {importReview && <span className="text-sm font-semibold">등록할 지역</span>}
                    <CatalogRegionFilters assignment optional={importReview} emptyRegionLabel={importReview ? '미분류 지역' : undefined}
                        value={region} onChange={value => { setRegion(value); onChange(); }} />
                </div>
                <label className="place-field-label">한 줄 설명
                    <input className="place-field min-w-0 text-sm" name="short_description" maxLength={100}
                        defaultValue={place.short_description ?? ''} placeholder="예: 하코다테항을 내려다보는 전망대" />
                </label>
            </>} />
        <Disclosure title="지도 아이콘">
            <div className="mt-3">
                <PlaceIconPicker value={icon ?? placeCategoryIcon(category)} color={color}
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
            {hasCatalogMenu(category) && <CatalogMenuFields key={category} initial={catalogMenu(place.category_details)} stagedFiles={stagedMenuFiles} onChange={onChange} />}
        </Disclosure>}
    </>;
}
