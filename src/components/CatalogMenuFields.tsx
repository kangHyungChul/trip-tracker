import { useState } from 'react';
import { catalogMenuPhoto, MAX_CATALOG_MENU_ITEMS, MAX_CATALOG_MENU_NAME, type CatalogMenuItem } from '../lib/catalogDetails';

export function CatalogMenuFields({ initial, onChange }: { initial: CatalogMenuItem[]; onChange: () => void }) {
    const [items, setItems] = useState(() => initial.map((item, key) => ({ ...item, key: String(key) })));
    return (
        <div className="mt-4 grid gap-3 border-t border-line pt-4">
            <h3 className="text-sm font-semibold">메뉴 목록</h3>
            {items.map((item, index) => <fieldset key={item.key} className="grid gap-2 rounded-lg border border-line p-3">
                <legend className="px-1 text-sm font-medium">메뉴 {index + 1}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                    <label className="grid gap-1 text-sm">메뉴 이름<input name="menu_name" maxLength={MAX_CATALOG_MENU_NAME} defaultValue={item.name} /></label>
                    <label className="grid gap-1 text-sm">메뉴 가격<input name="menu_price" maxLength={60} defaultValue={item.price} /></label>
                </div>
                <label className="grid gap-1 text-sm">메뉴 사진 URL
                    <input name="menu_photo" inputMode="url" maxLength={800} value={item.photo} placeholder="https://"
                        onChange={event => {
                            const photo = event.target.value;
                            setItems(current => current.map(row => row.key === item.key ? { ...row, photo } : row));
                        }} />
                </label>
                <label className="flex min-h-10 items-center gap-2 text-sm">
                    <input type="checkbox" name="menu_featured" value={index} defaultChecked={item.featured === true} onChange={onChange} />대표 메뉴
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
