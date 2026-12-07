import { getMemberClient } from './memberAuth';
import type { CatalogPlace, PlaceDraft } from './placeCatalog';
import type { LatLng } from './coordinates';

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

export async function updateCatalogDraftCoordinates(place: PlaceDraft, point: LatLng) {
    const client = await getMemberClient();
    let update = client.from('catalog_place_drafts').update({ lat: point.lat, lng: point.lng })
        .eq('id', place.id).eq('name', place.name).eq('local_name', place.local_name).eq('address', place.address);
    update = place.lat === null ? update.is('lat', null) : update.eq('lat', place.lat);
    update = place.lng === null ? update.is('lng', null) : update.eq('lng', place.lng);
    const { data, error } = await update.select().maybeSingle<PlaceDraft>();
    if (error) throw error;
    if (!data) throw new Error('장소가 변경됐거나 저장할 수 없습니다. 화면을 새로고침하고 다시 조회해 주세요.');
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

const DELETE_ERRORS: Record<string, string> = {
    catalog_admin_required: '관리자만 장소를 삭제할 수 있습니다.',
    catalog_place_missing: '이미 삭제된 장소입니다. 화면을 새로고침해 주세요.',
};

/** 초안과 공개본을 함께 삭제합니다. (DB 함수 delete_catalog_place, 마이그레이션 20261204074430) */
export async function deleteCatalogPlace(id: string) {
    const client = await getMemberClient();
    const { error } = await client.rpc('delete_catalog_place', { place_id: id });
    if (!error) return;
    // 마이그레이션이 아직 적용되지 않으면 PostgREST 가 함수를 찾지 못합니다.
    if (error.code === 'PGRST202') throw new Error('DB에 장소 삭제 기능이 아직 적용되지 않았습니다. Supabase 마이그레이션을 적용해 주세요.');
    const known = Object.keys(DELETE_ERRORS).find(key => error.message?.includes(key));
    throw new Error(known ? DELETE_ERRORS[known] : error.message || '장소를 삭제하지 못했습니다.');
}

export async function importCatalogDrafts(places: Omit<PlaceDraft, 'id'>[]) {
    const client = await getMemberClient();
    const { data, error } = await client.from('catalog_place_drafts').insert(places).select().returns<PlaceDraft[]>();
    if (error) throw error;
    return data;
}
