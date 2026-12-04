import { isCloudEnabled } from './cloudTrips';
import { readMeta, syncedRevision } from './syncMetadata';

/**
 * 여행별 저장 상태
 *  - local: Supabase 미설정 (기기에만 저장)
 *  - pending: 올릴 변경이 있음 (곧 저장)   - saving: 저장 중   - saved: 클라우드와 같음
 *  - offline: 오프라인이라 대기 중          - error: 실패 (message 참고)
 *  - conflict: 다른 기기 변경과 충돌, 사용자 선택 필요
 */
export type SyncState = 'local' | 'pending' | 'saving' | 'saved' | 'offline' | 'error' | 'conflict';
export interface SyncStatus {
    state: SyncState;
    message: string;
}

export const ACCESS_BLOCKED_MESSAGE = '변경 내용을 이 기기에 보관했습니다. 저장·백업에서 내려받아 새 여행으로 가져올 수 있습니다.';

const statuses = new Map<string, SyncStatus>();
const statusListeners = new Set<() => void>();

export function setStatus(id: string, state: SyncState, message = '') {
    statuses.set(id, { state, message });
    statusListeners.forEach(listener => listener());
}

/**
 * 여행의 현재 저장 상태. useSyncExternalStore 가 같은 객체를 받아야 다시 그리지 않으므로,
 * 처음 물을 때 계산한 값을 Map 에 넣어 두고 이후에는 같은 객체를 돌려줍니다.
 */
export function getSyncStatus(id: string): SyncStatus {
    let status = statuses.get(id);
    if (!status) {
        const meta = readMeta(id);
        const state: SyncState = meta?.accessBlocked ? 'error' : !isCloudEnabled() ? 'local' : meta?.dirty || syncedRevision(meta) === null ? 'pending' : 'saved';
        status = { state, message: meta?.accessBlocked ? ACCESS_BLOCKED_MESSAGE : '' };
        statuses.set(id, status);
    }
    return status;
}

export function clearStatus(id: string) {
    statuses.delete(id);
}

export function subscribeSyncStatus(listener: () => void) {
    statusListeners.add(listener);
    return () => void statusListeners.delete(listener);
}
