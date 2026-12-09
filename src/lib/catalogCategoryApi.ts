import { getMemberClient } from './memberAuth';
import { isPlaceCategory, type CatalogCategoryGroup } from './placeCategories';
import { isStopIcon } from './stopIcons';

type CategoryRow = { id: string; parent_id: string | null; label: string; default_icon: string };

export async function fetchCatalogCategories(): Promise<CatalogCategoryGroup[]> {
    const client = await getMemberClient();
    const { data, error } = await client.from('catalog_categories').select('id,parent_id,label,default_icon')
        .order('sort_order').order('label').returns<CategoryRow[]>();
    if (error) throw error;
    return (data ?? []).flatMap(row => row.parent_id || !isPlaceCategory(row.id) || !isStopIcon(row.default_icon) ? [] : [{
        key: row.id, label: row.label, defaultIcon: row.default_icon,
        categories: [row.id, ...(data ?? []).flatMap(child => child.parent_id === row.id && isPlaceCategory(child.id) ? [child.id] : [])],
    }]);
}

export async function saveCatalogCategory(label: string, defaultIcon: CatalogCategoryGroup['defaultIcon'], id?: string) {
    const client = await getMemberClient();
    const value = { label, default_icon: defaultIcon };
    const request = id
        ? client.from('catalog_categories').update(value).eq('id', id)
        : client.from('catalog_categories').insert(value);
    const { error } = await request.select('id').single();
    if (error) throw error;
}

export async function deleteCatalogCategory(id: string) {
    const client = await getMemberClient();
    const { error } = await client.from('catalog_categories').delete().eq('id', id).select('id').single();
    if (error) throw error;
}
