import { useState } from 'react';
import { catalogMenuPhoto, formatCatalogMenuPrice, MAX_CATALOG_MENU_ITEMS, MAX_CATALOG_MENU_NAME, type CatalogMenuItem } from '../lib/catalogDetails';

export function CatalogMenuFields({ initial, onChange, stagedFiles }: {
    initial: CatalogMenuItem[]; onChange: () => void; stagedFiles?: readonly (File | undefined)[];
}) {
    const [items, setItems] = useState(() => initial.map((item, key) => ({
        ...item, key: String(key), upload: Boolean(item.photoPath || stagedFiles?.[key]),
    })));
    return (
        <div className="mt-4 grid gap-3 border-t border-line pt-4">
            <h3 className="text-sm font-semibold">메뉴 목록</h3>
            {items.map((item, index) => <fieldset key={item.key} className="grid gap-2 rounded-lg border border-line p-3">
                <legend className="px-1 text-sm font-medium">메뉴 {index + 1}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                    <label className="grid gap-1 text-sm">메뉴 이름<input name="menu_name" maxLength={MAX_CATALOG_MENU_NAME} defaultValue={item.name} /></label>
                    <label className="grid gap-1 text-sm">메뉴 가격<input name="menu_price" inputMode="decimal" maxLength={60}
                        defaultValue={formatCatalogMenuPrice(item.price)} placeholder="예: 1,200"
                        onBlur={event => { event.currentTarget.value = formatCatalogMenuPrice(event.currentTarget.value); }} /></label>
                </div>
                <label className="grid gap-1 text-sm">사진 입력 방식
                    <select value={item.upload ? 'upload' : 'url'} onChange={event => {
                        const upload = event.target.value === 'upload';
                        setItems(current => current.map(row => row.key === item.key ? { ...row, upload } : row));
                        onChange();
                    }}><option value="url">사진 URL</option><option value="upload">이미지 업로드</option></select>
                </label>
                <label className="gap-1 text-sm" hidden={item.upload}>메뉴 사진 URL
                    <input name="menu_photo" inputMode="url" maxLength={800} value={item.upload ? '' : item.photo} placeholder="https://"
                        onChange={event => {
                            const photo = event.target.value;
                            setItems(current => current.map(row => row.key === item.key ? { ...row, photo } : row));
                        }} />
                </label>
                <label className="gap-1 text-sm" hidden={!item.upload}>메뉴 사진 파일
                    <input key={String(item.upload)} name="menu_photo_file" type="file" accept="image/jpeg,image/png,image/webp" onChange={onChange} />
                    {item.upload && stagedFiles?.[Number(item.key)] && <span className="block text-xs text-muted">{stagedFiles[Number(item.key)]?.name}</span>}
                    {item.upload && item.photoPath && <span className="block text-xs text-muted">새 파일을 선택하면 기존 사진을 교체합니다.</span>}
                </label>
                <input type="hidden" name="menu_photo_path" value={item.upload ? item.photoPath ?? '' : ''} />
                <input type="hidden" name="menu_staged_photo" value={item.upload && stagedFiles?.[Number(item.key)] ? item.key : ''} />
                <label className="flex min-h-10 items-center gap-2 text-sm">
                    <input type="checkbox" name="menu_featured" value={index} defaultChecked={item.featured === true} onChange={onChange} />대표 메뉴
                </label>
                {!item.upload && catalogMenuPhoto(item.photo) && <img src={catalogMenuPhoto(item.photo)} alt="" className="h-24 w-32 rounded-lg object-cover" referrerPolicy="no-referrer" />}
                <button type="button" className="btn btn-text justify-self-end" onClick={() => {
                    setItems(current => current.filter(row => row.key !== item.key));
                    onChange();
                }}>메뉴 {index + 1} 삭제</button>
            </fieldset>)}
            <button type="button" className="btn btn-outline justify-self-start" disabled={items.length >= MAX_CATALOG_MENU_ITEMS}
                onClick={() => {
                    const key = crypto.randomUUID();
                    setItems(current => [...current, { key, name: '', price: '', photo: '', upload: false }]);
                    onChange();
                }}>메뉴 추가</button>
        </div>
    );
}
