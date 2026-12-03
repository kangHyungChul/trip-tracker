import { describe, expect, it } from 'vitest';
import { catalogPublication } from './catalogPublication';
import type { PlaceDraft } from './placeCatalog';

const live: PlaceDraft = {
    id: 'one', name: '카페', local_name: '', aliases: '', category: 'cafe',
    lat: 41.77, lng: 140.73, address: '', description: '', hours: '', website: '', review_note: '',
    icon: null, icon_color: '#7c3aed', category_details: { menu: '라테', price: '500엔' },
};

describe('catalogPublication', () => {
    it('marks saved places without a public copy as private drafts', () => {
        expect(catalogPublication(live)).toBe('draft');
    });

    it('ignores private notes and JSON object key order', () => {
        const draft = { ...live, review_note: '관리자 메모', category_details: { price: '500엔', menu: '라테' } };
        expect(catalogPublication(draft, live)).toBe('published');
    });

    it('marks an unpublished public-field change as pending', () => {
        expect(catalogPublication({ ...live, icon_color: '#ea580c' }, live)).toBe('pending');
        expect(catalogPublication({ ...live, hours: '10:00~18:00' }, live)).toBe('pending');
    });
});
