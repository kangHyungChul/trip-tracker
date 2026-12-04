import { getMemberClient } from './memberAuth';
import type { CatalogPlace, PlaceDraft } from './placeCatalog';

export async function loadCatalogAdmin() {
    const client = await getMemberClient();
    const [drafts, published] = await Promise.all([
        client.from('catalog_place_drafts').select('*').order('name').returns<PlaceDraft[]>(),
        client.from('catalog_places').select('*').returns<CatalogPlace[]>(),
    ]);
    if (drafts.error || published.error) throw drafts.error ?? published.error;
    return { drafts: drafts.data ?? [], published: published.data ?? [] };
}

export async function saveCatalogDraft(place: PlaceDraft) {
    const client = await getMemberClient();
    const { data, error } = await client.from('catalog_place_drafts').upsert(place).select().single<PlaceDraft>();
    if (error) throw error;
    return data;
}

export async function publishCatalogDraft(id: string) {
    const client = await getMemberClient();
    const { data, error } = await client.rpc('publish_catalog_place', { place_id: id });
    if (error || !data) throw error ?? new Error('공개 권한을 확인해 주세요.');
}

export async function readPublishedPlace(id: string) {
    const client = await getMemberClient();
    const { data, error } = await client.from('catalog_places').select('*').eq('id', id).single<CatalogPlace>();
    if (error) throw error;
    return data;
}

export async function unpublishCatalogPlace(id: string) {
    const client = await getMemberClient();
    const { error } = await client.from('catalog_places').delete().eq('id', id).select('id').single();
    if (error) throw error;
}

export async function importCatalogDrafts(places: Omit<PlaceDraft, 'id'>[]) {
    const client = await getMemberClient();
    const { data, error } = await client.from('catalog_place_drafts').insert(places).select().returns<PlaceDraft[]>();
    if (error) throw error;
    return data;
}
