// Supabase 회원 여행 요청. 모든 요청에 회원 세션을 사용합니다.

import { errorMessage } from './errors';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getMemberClient, getMemberDataClient, memberAuthConfigured, memberProjectUrl } from './memberAuth';
import { tripMemberId } from './storage';
import { toTripPayload } from './tripPayload';
import { parseTrip } from './trip';
import type { TripPermission } from './tripStore';
import type { Trip } from '../types';

/** 저장 시 DB revision 이 앱이 알던 값과 달라 거부됨 (다른 기기가 먼저 저장·삭제함) */
export class ConflictError extends Error {}
/** DB 가 요청 형식을 거부함 (마이그레이션 미적용·잘못된 ID 등). 재시도해도 소용없는 오류 */
export class InvalidRequestError extends Error {}
export class TripAccessError extends InvalidRequestError {}

/** 클라우드 행 1개 */
export interface CloudRow {
    id: string;
    permission: TripPermission;
    revision: number;
    updatedAt: string;
    /** 휴지통에 있으면 삭제 시각, 아니면 null */
    deletedAt: string | null;
    /** 형식이 올바르면 검증된 여행, 읽지 못하면 null */
    trip: Trip | null;
    /** trip 이 null 일 때 사유 */
    error: string;
}

// 연결 설정은 페이지를 열 때 한 번 정합니다. (설정을 바꾸면 새로고침으로 적용)
let connectError = '';

/** 클라우드 요청에 필요한 설정이 있는지 확인합니다. */
export const isCloudEnabled = () => memberAuthConfigured;
/** 현재 연결한 Supabase 프로젝트 URL (동기화 기록이 어느 프로젝트 것인지 구분용) */
export const cloudUrl = () => memberProjectUrl;
/** 연결 설정 오류 문구 (없으면 빈 문자열) */
export const cloudConnectError = () => connectError;

async function requireClient(): Promise<SupabaseClient> {
    if (!isCloudEnabled()) throw new Error('Supabase 연결 설정이 없습니다.');
    try {
        const client = await getMemberClient();
        const { data, error } = await client.auth.getSession();
        if (error) throw error;
        if (!data.session || data.session.user.id !== tripMemberId()) throw new InvalidRequestError('여행에 접근하려면 다시 로그인해 주세요.');
        connectError = '';
        return getMemberDataClient(data.session.access_token);
    } catch (error) {
        connectError = errorMessage(error);
        throw error;
    }
}

/** DB 행 → CloudRow (여행 ID 는 행 id 로 고정, 예전 형식 payload 도 자동 변환) */
function toRow(row: { id: string; owner_id: string; trip_access?: string | null; payload: unknown; revision: number; updated_at: string; deleted_at: string | null }): CloudRow {
    const base = { id: row.id, permission: rowPermission(row), revision: row.revision, updatedAt: row.updated_at, deletedAt: row.deleted_at };
    try {
        return { ...base, trip: parseTrip(row.payload, { id: row.id }), error: '' };
    } catch (error) {
        return { ...base, trip: null, error: errorMessage(error) };
    }
}

function rowPermission(row: { owner_id: string; trip_access?: string | null }): TripPermission {
    if (row.owner_id === tripMemberId()) return 'owner';
    return row.trip_access === 'viewer' ? 'viewer' : 'editor';
}

const METADATA_COLUMNS = 'id,owner_id,trip_access,revision,updated_at,deleted_at';
const COLUMNS = `${METADATA_COLUMNS},payload` as const;
const LIST_PAGE_SIZE = 250;

export async function listCloudTripVersions(): Promise<CloudRow[]> {
    const client = await requireClient();
    const trips: CloudRow[] = [];
    let after = '';
    for (;;) {
        const { data, error } = await client.from('trips').select(METADATA_COLUMNS).is('deleted_at', null)
            .gt('id', after).order('id').limit(LIST_PAGE_SIZE);
        if (error) throw new Error(error.message);
        trips.push(...data.map(row => ({ id: row.id, permission: rowPermission(row), revision: row.revision,
            updatedAt: row.updated_at, deletedAt: row.deleted_at, trip: null, error: '' })));
        if (data.length < LIST_PAGE_SIZE) return trips;
        after = data[data.length - 1].id;
    }
}

/** 지정한 활성 여행의 내용을 조회합니다. */
export async function listCloudTrips(ids: readonly string[]): Promise<CloudRow[]> {
    if (!ids.length) return [];
    const client = await requireClient();
    const trips: CloudRow[] = [];
    for (let start = 0; start < ids.length; start += 50) {
        const { data, error } = await client.from('trips').select(COLUMNS).is('deleted_at', null).in('id', ids.slice(start, start + 50));
        if (error) throw new Error(error.message);
        trips.push(...data.map(toRow));
    }
    return trips;
}

/** 휴지통의 여행 (최근 삭제 순, 최대 50개) */
export async function listDeletedTrips(): Promise<CloudRow[]> {
    const { data, error } = await (await requireClient())
        .from('trips')
        .select(COLUMNS)
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false })
        .limit(50);
    if (error) throw new Error(error.message);
    return (data ?? []).map(toRow);
}

/** 여행 1개 (휴지통 포함). 없으면 null */
export async function fetchCloudTrip(id: string): Promise<CloudRow | null> {
    const { data, error } = await (await requireClient()).from('trips').select(COLUMNS).eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ? toRow(data) : null;
}

/** DB 함수 오류 문구를 앱 오류 종류로 바꿉니다. */
function mapRpcError(error: { message: string }): Error {
    if (error.message.includes('client_upgrade_required')) return new InvalidRequestError('이 여행을 저장하려면 앱을 새로고침해 주세요.');
    if (error.message.includes('trip_access_denied')) return new TripAccessError('이 여행에 대한 권한이 없거나 여행이 삭제되었습니다.');
    if (error.message.includes('trip_member_not_found')) return new InvalidRequestError('이 이메일로 가입하고 인증을 마친 다른 회원을 찾을 수 없습니다.');
    if (error.message.includes('revision_conflict')) return new ConflictError('다른 기기에서 이 여행이 먼저 수정되었습니다.');
    if (error.message.includes('invalid_request')) return new InvalidRequestError('Supabase 가 요청을 거부했습니다. 최신 마이그레이션(npm run db:push)을 적용했는지 확인하세요.');
    if (error.message.includes('not_found')) return new InvalidRequestError('휴지통에서 여행을 찾지 못했습니다.');
    // 함수가 아예 없을 때 (마이그레이션 미적용) PostgREST 가 내는 문구
    if (/could not find the function|schema cache/i.test(error.message)) {
        return new InvalidRequestError('Supabase 에 trips 저장 함수가 없습니다. npm run db:push 로 마이그레이션을 적용하세요.');
    }
    return new Error(error.message);
}

/**
 * 여행 저장. expected = 이 기기가 마지막으로 맞춘 revision (처음 올리면 0).
 * @returns 저장 후 새 revision
 * @throws ConflictError 다른 기기가 먼저 저장·삭제한 경우
 */
export async function saveCloudTrip(trip: Trip, expected: number, currentWriter = true): Promise<number> {
    const client = await requireClient();
    const args = { p_id: trip.id, p_payload: toTripPayload(trip), p_expected_revision: expected };
    if (!currentWriter) throw new ConflictError('구버전에서 작성한 기기 데이터는 자동으로 저장할 수 없습니다.');
    const { data, error } = await client.rpc('save_member_trip', args);
    if (error) throw mapRpcError(error);
    return data as number;
}

async function manageTrip(id: string, action: 'trash' | 'restore' | 'purge'): Promise<number> {
    const { data, error } = await (await requireClient()).rpc('manage_member_trip', { p_id: id, p_action: action });
    if (error) throw mapRpcError(error);
    return data as number;
}

export const deleteCloudTrip = (id: string) => manageTrip(id, 'trash');
export const restoreCloudTrip = (id: string) => manageTrip(id, 'restore');
export const purgeCloudTrip = (id: string) => manageTrip(id, 'purge');

export type CollaboratorRole = 'viewer' | 'editor';
export interface TripCollaborator { user_id: string; email: string; role: CollaboratorRole }

export async function listTripCollaborators(id: string): Promise<TripCollaborator[]> {
    const { data, error } = await (await requireClient()).rpc('trip_collaborator_permissions', { p_id: id });
    if (error) throw mapRpcError(error);
    return data ?? [];
}

export async function checkTripInvitee(id: string, email: string): Promise<'available' | 'existing' | 'unavailable'> {
    const { data, error } = await (await requireClient()).rpc('check_trip_invitee', { p_id: id, p_email: email });
    if (error) throw mapRpcError(error);
    return data === 'available' || data === 'existing' ? data : 'unavailable';
}

export async function inviteTripCollaborator(id: string, email: string, role: CollaboratorRole): Promise<void> {
    const { error } = await (await requireClient()).rpc('invite_trip_collaborator', { p_id: id, p_email: email, p_role: role });
    if (error) throw mapRpcError(error);
}

export async function changeTripCollaboratorRole(id: string, userId: string, role: CollaboratorRole): Promise<void> {
    const { error } = await (await requireClient()).rpc('change_trip_collaborator_role', { p_id: id, p_user: userId, p_role: role });
    if (error) throw mapRpcError(error);
}

export async function removeTripEditor(id: string, userId: string): Promise<void> {
    const { error } = await (await requireClient()).rpc('remove_trip_editor', { p_id: id, p_user: userId });
    if (error) throw mapRpcError(error);
}
