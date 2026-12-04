import { cloudUrl } from './cloudTrips';
import { PENDING_DELETES_KEY, readItem, removeItem, syncKey, writeItem } from './storage';

/** 여행 1개의 동기화 기록 */
interface SyncMeta {
    url: string;      // 어느 Supabase 프로젝트 기준인지 (프로젝트를 바꾸면 기록 무효)
    revision: number; // 마지막으로 클라우드와 맞춘 revision (0 = 아직 올린 적 없음)
    accessBlocked?: boolean;
    dirty: boolean;   // 기기에만 있고 아직 올리지 못한 변경이 있는지
}

export function readMeta(id: string): SyncMeta | null {
    try {
        const value = JSON.parse(readItem(syncKey(id)) ?? 'null') as SyncMeta | null;
        return value && typeof value.revision === 'number' ? value : null;
    } catch {
        return null;
    }
}

export const writeMeta = (id: string, meta: SyncMeta) => writeItem(syncKey(id), JSON.stringify(meta));

/** 현재 프로젝트 기준으로 맞춘 revision. 기록이 없거나 다른 프로젝트 것이면 null (= 한 번도 안 올림) */
export const syncedRevision = (meta: SyncMeta | null) => (meta && meta.url === cloudUrl() && meta.revision > 0 ? meta.revision : null);

/** 오프라인 중 삭제해 아직 클라우드에 반영 못 한 여행 ID 들 */
export function readPendingDeletes(): string[] {
    try {
        const value = JSON.parse(readItem(PENDING_DELETES_KEY) ?? '[]') as unknown;
        return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
    } catch {
        return [];
    }
}
export const writePendingDeletes = (ids: string[]) => (ids.length ? writeItem(PENDING_DELETES_KEY, JSON.stringify(ids)) : removeItem(PENDING_DELETES_KEY));
