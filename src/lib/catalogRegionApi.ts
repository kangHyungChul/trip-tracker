import { catalogRegionsFromRows, type CatalogRegionRow } from './catalogRegions';
import { getMemberClient } from './memberAuth';

export async function fetchCatalogRegions() {
    const client = await getMemberClient();
    const { data, error } = await client.from('catalog_regions').select('id,parent_id,label').order('label').returns<CatalogRegionRow[]>();
    if (error) throw error;
    return catalogRegionsFromRows(data ?? []);
}

export async function saveCatalogRegion(label: string, parentId: string | null, existingId?: string) {
    const client = await getMemberClient();
    if (existingId) {
        const { error } = await client.from('catalog_regions').update({ label }).eq('id', existingId).select('id').single();
        if (error) throw error;
        return;
    }
    const key = crypto.randomUUID();
    const { error } = await client.from('catalog_regions').insert({
        id: parentId ? parentId + ':' + key : 'region-' + key, parent_id: parentId, label,
    });
    if (error) throw error;
}

export async function deleteCatalogRegion(id: string) {
    const client = await getMemberClient();
    const { error } = await client.rpc('delete_catalog_region', { region_id: id });
    if (error) throw error;
}
