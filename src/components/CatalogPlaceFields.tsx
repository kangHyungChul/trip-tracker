import { Disclosure } from './common';
import { CatalogRegionFilters } from './CatalogRegionFilters';
import { catalogRegionOf } from '../lib/catalogRegions';
import { DEFAULT_ICON_COLOR } from '../lib/iconColors';
import { useState } from 'react';
import type { PlaceDraft } from '../lib/placeCatalog';
import { catalogDetailText, catalogMenu, catalogMenuPhoto, categoryPlaceFields, hasCatalogMenu, MAX_CATALOG_MENU_ITEMS, type CatalogMenuItem } from '../lib/catalogDetails';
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
        <CatalogRegionFilters assignment value={region} onChange={value => { setRegion(value); onChange(); }} />
        <PlaceRegistrationFields initial={place} bias={bias} showAddress mapIcon={{ category: icon ?? category, color: color ?? DEFAULT_ICON_COLOR }}
            onLocated={onChange} onCategoryChange={setCategory} />
        <Disclosure title="지도 아이콘">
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

function CatalogMenuFields({ initial, onChange }: { initial: CatalogMenuItem[]; onChange: () => void }) {
    const [items, setItems] = useState(() => initial.map((item, key) => ({ ...item, key: String(key) })));
    return (
        <div className="mt-4 grid gap-3 border-t border-line pt-4">
            <h3 className="text-sm font-semibold">메뉴 목록</h3>
            {items.map((item, index) => <fieldset key={item.key} className="grid gap-2 rounded-lg border border-line p-3">
                <legend className="px-1 text-sm font-medium">메뉴 {index + 1}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                    <label className="grid gap-1 text-sm">메뉴 이름<input name="menu_name" maxLength={100} defaultValue={item.name} /></label>
                    <label className="grid gap-1 text-sm">메뉴 가격<input name="menu_price" maxLength={60} defaultValue={item.price} /></label>
                </div>
                <label className="grid gap-1 text-sm">메뉴 사진 URL
                    <input name="menu_photo" inputMode="url" maxLength={800} value={item.photo} placeholder="https://"
                        onChange={event => {
                            const photo = event.target.value;
                            setItems(current => current.map(row => row.key === item.key ? { ...row, photo } : row));
                        }} />
                </label>
                {catalogMenuPhoto(item.photo) && <img src={catalogMenuPhoto(item.photo)} alt="" className="h-24 w-32 rounded-lg object-cover" referrerPolicy="no-referrer" />}
                <button type="button" className="btn btn-text justify-self-end" onClick={() => {
                    setItems(current => current.filter(row => row.key !== item.key));
                    onChange();
                }}>메뉴 {index + 1} 삭제</button>
            </fieldset>)}
            <button type="button" className="btn btn-outline justify-self-start" disabled={items.length >= MAX_CATALOG_MENU_ITEMS}
                onClick={() => {
                    const key = crypto.randomUUID();
                    setItems(current => [...current, { key, name: '', price: '', photo: '' }]);
                    onChange();
                }}>메뉴 추가</button>
        </div>
    );
}

