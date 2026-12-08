import { getMemberClient } from './memberAuth';
import type { CatalogPlaceUsage } from './catalogAdmin';
import type { AssignableMemberRole, MemberRole } from './memberRole';
import type { LatLng } from './coordinates';
export type CatalogMember = { user_id: string; email: string | null; role: MemberRole; confirmed: boolean };
export type ReportStatus = 'open' | 'resolved' | 'dismissed';
export const reportReasons = { location: '잘못된 위치', closed: '폐업', hours: '영업시간 오류', other: '기타' } as const;
export type CatalogReportReason = keyof typeof reportReasons;
export type CatalogReport = { id: string; place_id: string | null; place_name: string; reason: CatalogReportReason | 'new_place'; note: string;
    proposed_address?: string; proposed_url?: string; proposed_lat?: number | null; proposed_lng?: number | null;
    linked_place_id?: string | null; created_at: string; resolved_at?: string | null; automatically_dismissed?: boolean; status: ReportStatus };
export type CatalogHistory = { id: number; batch_id: string; place_id: string; place_name: string; actor: string | null;
    created_at: string; before_fields: Record<string, unknown> | null; after_fields: Record<string, unknown>; undone_at: string | null };
export type ImportFailure = { place_id: string; place_name: string; reason: string; created_at: string };

function workspaceError(error: { code?: string; message: string }) {
    const messages: Record<string, string> = {
        catalog_admin_required: '관리자만 사용할 수 있습니다.',
        catalog_super_admin_required: '슈퍼관리자만 회원 등급을 변경할 수 있습니다.',
        catalog_super_admin_locked: '슈퍼관리자 등급은 회원관리에서 변경할 수 없습니다.',
        catalog_last_admin: '마지막 관리자의 권한은 해제할 수 없습니다.',
        catalog_import_conflict: '조회 이후 변경된 장소입니다. 최신 내용을 다시 확인해 주세요.',
        catalog_history_live_snapshot_missing: '이 작업의 이전 공개 좌표 기록이 없어 되돌릴 수 없습니다.',
        catalog_place_usage_changed: '연결 건수가 바뀌었습니다. 다시 확인해 주세요.',
        catalog_merge_target_must_be_public: '공개 중인 원본을 병합하려면 기준 장소도 공개 중이어야 합니다.',
        catalog_report_already_processed: '이미 처리된 제보입니다.',
        catalog_report_missing: '제보를 찾을 수 없습니다.',
        catalog_place_missing: '등록할 장소를 찾을 수 없습니다.',
        catalog_new_place_details_required: '장소 이름과 위치를 입력해 주세요.',
        catalog_sign_in_required: '로그인 후 제보할 수 있습니다.',
        catalog_history_unavailable: '이미 되돌렸거나 찾을 수 없는 작업입니다.',
    };
    if (error.code === 'PGRST202') return new Error('관리 도구를 사용하려면 DB 마이그레이션을 적용해 주세요.');
    const key = Object.keys(messages).find(value => error.message.includes(value));
    return new Error(key ? messages[key] : error.message);
}

async function workspace<T>(action: string, value?: string, id?: string, cursor?: number, placeIds?: readonly string[]) {
    const client = await getMemberClient();
    const { data, error } = placeIds === undefined ? await client.rpc('admin_catalog_workspace', {
        p_action: action, p_value: value ?? null, p_id: id ?? null, p_cursor: cursor ?? null,
    }) : await client.rpc('read_scoped_catalog_tasks', {
        p_action: action, p_places: placeIds, p_status: value ?? null, p_cursor: cursor ?? null,
    });
    if (error) throw workspaceError(error);
    return data as T;
}

export const readWorkspaceSummary = (placeIds?: readonly string[]) => workspace<{ reports: number; history: number; failures: number }>('summary', undefined, undefined, undefined, placeIds);
export const recordCatalogFailure = (id: string, reason: string) => workspace('record-failure', reason, id);
export const listCatalogFailures = (placeIds?: readonly string[]) => workspace<ImportFailure[]>('failures', undefined, undefined, undefined, placeIds);
export const dismissCatalogFailure = (id: string) => workspace('dismiss-failure', undefined, id);
export const listCatalogMembers = (query: string) => workspace<CatalogMember[]>('members', query);
export const updateCatalogMemberRole = (id: string, role: AssignableMemberRole) => workspace('role', role, id);
export const CATALOG_REPORT_PAGE_SIZE = 20;
export async function listCatalogReports(status: ReportStatus, page: number, placeIds?: readonly string[]) {
    const client = await getMemberClient();
    const { data, error } = await client.rpc('list_catalog_report_page', { p_status: status, p_page: page, p_places: placeIds ?? null });
    if (error) throw workspaceError(error);
    return data as CatalogReport[];
}
export const resolveCatalogReport = (id: string, status: Exclude<ReportStatus, 'open'>) => workspace('resolve-report', status, id);

export async function completeNewPlaceReport(reportId: string, placeId: string) {
    const client = await getMemberClient();
    const { error } = await client.rpc('complete_new_catalog_place_report', { p_report: reportId, p_place: placeId });
    if (error) throw workspaceError(error);
}
export const setCatalogClosure = (id: string, closed: boolean) => workspace('closure', closed ? 'closed' : 'open', id);
export const setCatalogPublication = (id: string, published: boolean) => workspace('publication', published ? 'published' : 'draft', id);
export const listCatalogHistory = (cursor?: number, placeIds?: readonly string[]) => workspace<CatalogHistory[]>('history', undefined, undefined, cursor, placeIds);

export async function undoCatalogHistory(id: number) {
    const client = await getMemberClient();
    const { error } = await client.rpc('undo_catalog_import', { p_history: id });
    if (error) throw workspaceError(error);
}

export async function submitCatalogReport(id: string, reason: CatalogReportReason, note: string) {
    const client = await getMemberClient();
    const { error } = await client.rpc('submit_catalog_place_report', { p_id: id, p_reason: reason, p_note: note });
    if (error) throw workspaceError(error);
}

export async function submitMapPlaceReport(subject: { name: string } | { placeId: string }, address: string, url: string, note: string, position: LatLng | null) {
    const client = await getMemberClient();
    const fields = { p_address: address, p_url: url, p_note: note, p_lat: position?.lat ?? null, p_lng: position?.lng ?? null };
    const { error } = 'placeId' in subject
        ? await client.rpc('submit_catalog_location_report', { p_place: subject.placeId, ...fields })
        : await client.rpc('submit_new_catalog_place_report', { p_name: subject.name, ...fields });
    if (error) throw workspaceError(error);
}

export async function mergeCatalogPlaces(source: string, target: string, usage: CatalogPlaceUsage, patch: Record<string, unknown>, before: Record<string, unknown>) {
    const client = await getMemberClient();
    const { error } = await client.rpc('merge_catalog_places', {
        p_source: source, p_target: target, p_expected: usage, p_patch: patch, p_before: before,
    });
    if (error) throw workspaceError(error);
}
