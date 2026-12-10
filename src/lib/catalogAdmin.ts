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
    const { data, error } = await client.rpc('correct_catalog_place_coordinates', {
        place_id: place.id,
        original_name: place.name,
        original_local_name: place.local_name,
        original_address: place.address,
        original_lat: place.lat,
        original_lng: place.lng,
        corrected_lat: point.lat,
        corrected_lng: point.lng,
    });
    if (error) throw error;
    if (!data) throw new Error('장소가 변경됐거나 저장할 수 없습니다. 화면을 새로고침하고 다시 조회해 주세요.');
    return data as { draft: PlaceDraft; published: CatalogPlace | null };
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
    catalog_place_not_trashed: '휴지통에 있는 장소만 이 작업을 할 수 있습니다.',
    catalog_place_usage_changed: '연결된 일정 또는 북마크가 변경되었습니다. 영향 범위를 다시 확인해 주세요.',
};

export interface CatalogPlaceUsage {
    trips: number;
    stops: number;
    candidates: number;
    bookmarks: number;
}

async function manageCatalogTrash(id: string, action: 'trash' | 'restore' | 'impact' | 'purge', usage?: CatalogPlaceUsage) {
    const client = await getMemberClient();
    const { data, error } = await client.rpc('manage_catalog_place_trash', { p_id: id, p_action: action, p_expected: usage ?? null });
    if (!error) return data;
    if (error.code === 'PGRST202') throw new Error('장소 휴지통을 사용하려면 Supabase 마이그레이션을 적용해 주세요.');
    const known = Object.keys(DELETE_ERRORS).find(key => error.message?.includes(key));
    throw new Error(known ? DELETE_ERRORS[known] : error.message || '장소를 삭제하지 못했습니다.');
}

export const trashCatalogPlace = (id: string) => manageCatalogTrash(id, 'trash');
export const restoreCatalogPlace = (id: string) => manageCatalogTrash(id, 'restore');
export const purgeCatalogPlace = (id: string, usage: CatalogPlaceUsage) => manageCatalogTrash(id, 'purge', usage);
export async function readCatalogPlaceUsage(id: string): Promise<CatalogPlaceUsage> {
    return await manageCatalogTrash(id, 'impact') as CatalogPlaceUsage;
}

export async function applyCatalogImport(batchId: string, placeId: string, patch: Record<string, unknown>, before: Record<string, unknown> | null) {
    const client = await getMemberClient();
    const { error } = await client.rpc('apply_catalog_import', { p_batch: batchId, p_id: placeId, p_patch: patch, p_before: before });
    if (!error) return;
    if (error.code === 'PGRST202') throw new Error('JSON 선택 적용을 사용하려면 DB 마이그레이션을 먼저 적용해 주세요.');
    if (error.message.includes('catalog_import_conflict')) throw new Error('미리보기 이후 장소가 변경되었습니다. 파일을 다시 열어 비교해 주세요.');
    if (error.message.includes('catalog_category_archived')) throw new Error('카테고리가 삭제됐거나 존재하지 않습니다. 현재 카테고리를 선택해 주세요.');
    if (error.message.includes('catalog_region_archived')) throw new Error('지역이 삭제됐거나 존재하지 않습니다. 현재 지역을 선택해 주세요.');
    throw error;
}
