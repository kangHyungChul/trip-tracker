import { catalogRegionsFromRows, type CatalogRegionRow } from './catalogRegions';
import { getMemberClient } from './memberAuth';
import { isNewRegionIdentifier } from './catalogIdentifiers';

export async function fetchCatalogRegions() {
    const client = await getMemberClient();
    const { data, error } = await client.from('catalog_regions').select('id,parent_id,label').order('label').returns<CatalogRegionRow[]>();
    if (error) throw error;
    return catalogRegionsFromRows(data ?? []);
}

export async function saveCatalogRegion(label: string, parentId: string | null, clientId: string, existingId?: string) {
    const client = await getMemberClient();
    if (existingId) {
        const { error } = await client.from('catalog_regions').update({ label }).eq('id', existingId).select('id').single();
        if (error) throw error;
        return;
    }
    if (!isNewRegionIdentifier(clientId)) throw new Error('지역 ID 형식을 확인해 주세요.');
    const { error } = await client.from('catalog_regions').insert({
        id: parentId ? parentId + ':' + clientId : clientId, parent_id: parentId, label,
    });
    if (error) throw error;
}

export async function deleteCatalogRegion(id: string) {
    const client = await getMemberClient();
    const { error } = await client.rpc('delete_catalog_region', { region_id: id });
    if (error) throw error;
}
