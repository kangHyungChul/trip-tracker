import { describe, expect, it } from 'vitest';
import { readCatalogPlaceForm } from './catalogPlaceForm';
import { catalogMenu } from './catalogDetails';

describe('catalog editor data', () => {
    it('recovers an old featured menu description as an editable menu item', () => {
        const menus = catalogMenu({ menu: '계절 대표 요리', menuItems: [{ name: '라테', price: '', photo: '' }] });
        expect(menus.at(-1)).toEqual({ name: '계절 대표 요리', price: '', photo: '', featured: true });
        expect(catalogMenu({ menu: '라테', menuItems: [{ name: '라테', price: '', photo: '' }] })).toEqual([
            { name: '라테', price: '', photo: '', featured: true },
        ]);
    });
    it('uses the same public category details and menu for preview and save', () => {
        const form = new FormData();
        for (const [key, value] of Object.entries({
            name: ' 카페 ', category: 'cafe', lat: '0', lng: '140',
            detail_menu: '이전 대표 메뉴', menu_name: '라테', menu_price: '500엔', menu_photo: '', menu_featured: '1',
        })) form.set(key, value);
        form.append('menu_name', '케이크');
        form.append('menu_price', '');
        form.append('menu_photo', '');
        const draft = readCatalogPlaceForm(form, 'one');
        expect(draft.category_details).not.toHaveProperty('menu');
        expect(draft).toMatchObject({
            id: 'one', name: '카페', lat: 0, lng: 140,
            category_details: { menuItems: [{ name: '라테', price: '500엔', photo: '' }, { name: '케이크', price: '', photo: '', featured: true }] },
        });
    });

    it('blocks preview and save while a location is resolving', () => {
        const form = new FormData();
        form.set('location_pending', '1');
        expect(() => readCatalogPlaceForm(form, 'one')).toThrow('장소 정보를 가져온 뒤 다시 시도해 주세요.');
    });
});
