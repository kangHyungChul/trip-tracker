import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, Inbox, MapPin, MapPinPlus, MessageSquareWarning } from 'lucide-react';
import { useConfirm } from '../hooks/useConfirm';
import { useUrlJson } from '../hooks/useHashRoute';
import { errorMessage } from '../lib/errors';
import {
    CATALOG_REPORT_PAGE_SIZE, dismissCatalogFailure, listCatalogFailures, listCatalogHistory, listCatalogMembers, listCatalogReports, reportReasons, resolveCatalogReport,
    undoCatalogHistory, updateCatalogMemberRole, type CatalogHistory, type CatalogMember, type CatalogReport,
    type ReportStatus,
} from '../lib/catalogWorkspace';
import { useMemberAccount } from '../hooks/useMemberAccount';
import { memberRoleLabels, type AssignableMemberRole } from '../lib/memberRole';
import { formatCatalogFieldValue, catalogImportFields } from '../lib/catalogDataImport';
import { Modal, ModalHead } from './Modal';
import { ExternalLink } from './common';
import { gmaps, safeURL } from '../lib/links';
import { completeNewPlaceReport } from '../lib/catalogWorkspace';
import type { PlaceDraft } from '../lib/placeCatalog';
import { matchesPlaceSearch, placeSearchKeyword } from '../lib/placeSearchText';

export type WorkspaceSection = 'members' | 'reports' | 'history' | 'failures';
const titles = { members: '회원 및 권한 관리', reports: '장소·오류 제보함', history: '장소 작업 이력', failures: '가져오기 실패' };
const reportLabels = { open: '미처리', resolved: '처리 완료', dismissed: '반려' };
const reportTone = { open: 'bg-amber-100 text-amber-900', resolved: 'bg-emerald-100 text-emerald-900', dismissed: 'bg-sunken text-muted' };
const dateLabel = (value: string) => new Date(value).toLocaleString('ko-KR');

function useWorkspaceRows<T>(fetchRows: () => Promise<T[]>) {
    const [rows, setRows] = useState<T[]>([]);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        let active = true;
        void fetchRows().then(items => {
            if (active) { setRows(items); setError(''); }
        }).catch(problem => {
            if (active) setError(errorMessage(problem, '목록을 불러오지 못했습니다.'));
        }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [fetchRows, revision]);
    const refresh = () => { setLoading(true); setRevision(value => value + 1); };
    return { rows, error, loading, refresh, setError };
}

export function CatalogWorkspaceDialog({ section, placeIds, places, reportRevision, onClose, backTo, onEdit, onNewReport, onCatalogChange }: {
    section: WorkspaceSection;
    places: readonly PlaceDraft[];
    reportRevision: number;
    placeIds?: readonly string[];
    onClose: () => void;
    backTo?: string;
    onEdit: (id: string) => void;
    onNewReport: (report: CatalogReport) => void;
    onCatalogChange: () => Promise<void>;
}) {
    return <Modal open labelledBy="catalog-workspace-title" onClose={onClose} size="wide">
        <ModalHead id="catalog-workspace-title" title={titles[section]} subtitle={placeIds !== undefined ? '작업 현황의 지역·카테고리 필터 적용 중' : undefined} onClose={onClose} backTo={backTo} />
        <div className="grid gap-3 p-4">
            {section === 'members' && <Members />}
            {section === 'reports' && <Reports key={reportRevision} onEdit={onEdit} onNewReport={onNewReport} placeIds={placeIds} places={places} />}
            {section === 'history' && <History onChange={onCatalogChange} placeIds={placeIds} />}
            {section === 'failures' && <ImportFailures placeIds={placeIds} />}
        </div>
    </Modal>;
}

function ImportFailures({ placeIds }: { placeIds?: readonly string[] }) {
    const fetchRows = useCallback(() => listCatalogFailures(placeIds), [placeIds]);
    const { rows, error, loading, refresh, setError } = useWorkspaceRows(fetchRows);
    async function clear(id: string) {
        try { await dismissCatalogFailure(id); refresh(); }
        catch (problem) { setError(errorMessage(problem, '실패 상태를 정리하지 못했습니다.')); }
    }
    return <>
        <Feedback error={error} loading={loading} empty={!rows.length} />
        <ul className="divide-y divide-line">{rows.map(row => <li key={row.place_id} className="grid gap-2 py-3">
            <p className="font-semibold">{row.place_name}</p>
            <p className="text-xs text-muted">{dateLabel(row.created_at)}</p>
            <p className="break-words text-sm">{row.reason}</p>
            <button type="button" className="btn btn-outline justify-self-start" disabled={loading} onClick={() => void clear(row.place_id)}>확인 완료</button>
        </li>)}</ul>
    </>;
}

function Feedback({ error, loading, empty }: { error: string; loading: boolean; empty: boolean }) {
    return <>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {loading && <p role="status" className="text-sm text-muted">불러오는 중…</p>}
        {!error && !loading && empty && <p className="text-sm text-muted">표시할 항목이 없습니다.</p>}
    </>;
}

function Members() {
    const { role: currentRole } = useMemberAccount();
    const confirm = useConfirm();
    const [query, setQuery] = useState('');
    const [busy, setBusy] = useState(false);
    const fetchRows = useCallback(() => listCatalogMembers(query), [query]);
    const { rows, error, loading, refresh, setError } = useWorkspaceRows(fetchRows);

    async function change(member: CatalogMember, role: AssignableMemberRole) {
        if (role === member.role || busy) return;
        if (!await confirm({ title: '회원 권한을 변경할까요?', message: `${member.email ?? '이메일 없음'} · ${role === 'admin' ? '관리자로 지정' : '일반 회원으로 변경'}`,
            confirmLabel: '권한 변경', danger: role === 'admin' })) return;
        setError('');
        setBusy(true);
        try { await updateCatalogMemberRole(member.user_id, role); refresh(); }
        catch (problem) { setError(errorMessage(problem, '권한을 변경하지 못했습니다.')); }
        finally { setBusy(false); }
    }
    function search(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setQuery(String(new FormData(event.currentTarget).get('query') ?? '').trim());
        refresh();
    }
    return <>
        <form className="flex gap-2" onSubmit={search}>
            <input type="search" name="query" aria-label="회원 이메일 검색" placeholder="이메일 검색" className="place-field min-w-0 flex-1" />
            <button className="btn btn-outline">검색</button>
        </form>
        <Feedback error={error} loading={loading} empty={!rows.length} />
        <ul className="divide-y divide-line">{rows.map(member => <li key={member.user_id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div className="min-w-0">
                <p className="break-all text-sm font-semibold">{member.email ?? '이메일 없음'}</p>
                <p className="text-xs text-muted">{member.confirmed ? '이메일 인증 완료' : '이메일 인증 대기'}</p>
            </div>
            {member.role === 'super_admin' || currentRole !== 'super_admin'
                ? <span className="rounded-md bg-primary-soft px-2 py-1 text-sm font-semibold text-primary-ink">
                    {memberRoleLabels[member.role]}{member.role === 'super_admin' && ' · 등급 고정'}
                </span>
                : <select aria-label={(member.email ?? member.user_id) + ' 권한'} value={member.role} disabled={busy || loading}
                onChange={event => void change(member, event.target.value as AssignableMemberRole)} className="place-field">
                <option value="member">회원</option><option value="admin">관리자</option>
            </select>}
        </li>)}</ul>
        {rows.length === 100 && <p className="text-sm text-muted">처음 100명입니다. 이메일로 검색해 대상을 좁힐 수 있습니다.</p>}
    </>;
}

function Reports({ onEdit, onNewReport, placeIds, places }: { onEdit: (id: string) => void; onNewReport: (report: CatalogReport) => void; placeIds?: readonly string[]; places: readonly PlaceDraft[] }) {
    const [status, setStatus] = useUrlJson<ReportStatus>('reportStatus', 'open',
        value => value === 'open' || value === 'resolved' || value === 'dismissed', true);
    const [busy, setBusy] = useState(false);
    const [linking, setLinking] = useState<string>();
    const [keyword, setKeyword] = useState('');
    const [placeId, setPlaceId] = useState('');
    const [page, setPage] = useState(1);
    const fetchRows = useCallback(() => listCatalogReports(status, page, placeIds), [status, page, placeIds]);
    const { rows, error, loading, refresh, setError } = useWorkspaceRows(fetchRows);
    async function resolve(report: CatalogReport, next: Exclude<ReportStatus, 'open'>) {
        setBusy(true);
        setError('');
        try { await resolveCatalogReport(report.id, next); refresh(); }
        catch (problem) { setError(errorMessage(problem, '제보 상태를 바꾸지 못했습니다.')); }
        finally { setBusy(false); }
    }
    async function link(report: CatalogReport) {
        if (!placeId || busy) return;
        setBusy(true);
        setError('');
        try {
            await completeNewPlaceReport(report.id, placeId);
            setLinking(undefined);
            refresh();
        } catch (problem) { setError(errorMessage(problem, '기존 장소에 연결하지 못했습니다.')); }
        finally { setBusy(false); }
    }
    return <>
        {placeIds !== undefined && <p className="text-xs text-muted">지역·카테고리가 지정되지 않은 신규 장소 제보는 전체 제보함에서 확인할 수 있습니다.</p>}
        <div role="group" aria-label="제보 처리 상태" className="grid grid-cols-3 gap-1 rounded-xl bg-sunken p-1">{(Object.keys(reportLabels) as ReportStatus[]).map(value =>
            <button key={value} type="button" className="min-h-10 rounded-lg px-2 text-sm font-semibold text-muted hover:bg-paper/70 aria-pressed:bg-paper aria-pressed:text-ink aria-pressed:shadow-sm" aria-pressed={status === value} onClick={() => {
                if (value !== status) { setPage(1); setStatus(value); refresh(); }
            }}>{reportLabels[value]}</button>)}</div>
        <p className="text-xs text-muted">페이지당 최대 {CATALOG_REPORT_PAGE_SIZE}건 · 접수 후 168시간 동안 미처리 시 자동 반려 · 완료·반려 시점부터 30일 후 목록에서 숨김</p>
        <Feedback error={error} loading={loading} empty={false} />
        {!loading && !error && !rows.length && <div className="grid justify-items-center gap-2 rounded-xl border border-dashed border-line py-10 text-muted">
            <Inbox className="size-6" aria-hidden="true" />
            <p className="text-sm">{reportLabels[status]} 제보가 없습니다.</p>
        </div>}
        <ul aria-label={reportLabels[status] + ' 제보 목록'} className="grid gap-2" aria-busy={loading}>{(loading ? [] : rows.slice(0, CATALOG_REPORT_PAGE_SIZE)).map(report => {
            const isNew = report.reason === 'new_place';
            const Icon = isNew ? MapPinPlus : MessageSquareWarning;
            return <li key={report.id} className="overflow-hidden rounded-xl border border-line bg-paper">
            <details>
                <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 hover:bg-bg">
                    <span className={`grid size-7 shrink-0 place-items-center rounded-md ${isNew ? 'bg-primary-soft text-primary-ink' : 'bg-amber-100 text-amber-900'}`}>
                        <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{report.place_name}</p>
                        <p className="truncate text-xs text-muted">{report.reason === 'new_place' ? '신규 장소' : reportReasons[report.reason]} · <time dateTime={report.created_at}>{dateLabel(report.created_at)}</time></p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${reportTone[report.status]}`}>{report.automatically_dismissed ? '자동 반려' : reportLabels[report.status]}</span>
                    <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden="true" />
                </summary>
            <div className="grid gap-2 border-t border-line px-3 py-2">
                {report.resolved_at && <p className="text-xs text-muted">처리 시각 · {dateLabel(report.resolved_at)}</p>}
                {report.note && <p className="rounded-xl bg-bg px-3 py-2.5 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap">{report.note}</p>}
                {report.proposed_address && <p className="flex items-start gap-2 text-sm text-muted"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span className="wrap-anywhere">{report.proposed_address}</span></p>}
                <div className="flex flex-wrap gap-x-4 gap-y-1 empty:hidden">
            {report.proposed_lat != null && report.proposed_lng != null && <ExternalLink
                href={gmaps(`${report.proposed_lat},${report.proposed_lng}`)} className="text-sm text-primary-ink">제보 위치를 지도에서 확인</ExternalLink>}
            {report.proposed_url && safeURL(report.proposed_url) && <ExternalLink href={safeURL(report.proposed_url)} className="text-sm text-primary-ink">제보 지도 링크</ExternalLink>}
            {report.linked_place_id && <p className="text-sm text-muted">연결 장소 · {places.find(place => place.id === report.linked_place_id)?.name ?? '현재 관리 목록에 없음'}</p>}
                </div>
            </div>
            <div className="flex flex-wrap gap-2 border-t border-line bg-bg px-4 py-3 empty:hidden sm:px-5">
                {(report.linked_place_id ?? report.place_id) && <button type="button" className="btn btn-outline"
                    onClick={() => onEdit(report.linked_place_id ?? report.place_id ?? '')}>장소 편집</button>}
                {report.reason === 'new_place' && report.status === 'open' && <>
                    <button type="button" className="btn btn-primary" disabled={busy} onClick={() => onNewReport(report)}>신규 장소 등록</button>
                    <button type="button" className="btn btn-outline" disabled={busy} aria-expanded={linking === report.id} onClick={() => {
                        setLinking(linking === report.id ? undefined : report.id);
                        setKeyword(report.place_name); setPlaceId('');
                    }}>기존 장소 연결</button>
                </>}
                {report.status === 'open' && <>
                    {report.reason !== 'new_place' && <button type="button" className="btn btn-primary" disabled={busy || loading} onClick={() => void resolve(report, 'resolved')}>처리 완료</button>}
                    <button type="button" className="btn btn-text ml-auto text-danger" disabled={busy || loading} onClick={() => void resolve(report, 'dismissed')}>반려</button>
                </>}
            </div>
            {linking === report.id && <fieldset className="m-4 grid gap-2 rounded-xl border border-line bg-paper p-3" disabled={busy}>
                <label className="grid gap-1 text-sm">등록 장소 검색
                    <input type="search" className="place-field" value={keyword} onChange={event => { setKeyword(event.target.value); setPlaceId(''); }} />
                </label>
                <label className="grid gap-1 text-sm">연결할 장소
                    <select className="place-field" value={placeId} onChange={event => setPlaceId(event.target.value)}>
                        <option value="">장소 선택</option>
                        {places.filter(place => matchesPlaceSearch(placeSearchKeyword(keyword), [place.name, place.local_name, place.address, place.aliases]))
                            .map(place => <option key={place.id} value={place.id}>{place.name}{place.address && ' · ' + place.address}</option>)}
                    </select>
                </label>
                <button type="button" className="btn btn-primary justify-self-start" disabled={!placeId} onClick={() => void link(report)}>연결하고 처리 완료</button>
            </fieldset>}
            </details>
        </li>;
        })}</ul>
        <nav aria-label="제보 목록 페이지" className="flex items-center justify-center gap-3">
            <button type="button" className="btn btn-outline btn-sm" disabled={page === 1 || loading} onClick={() => { setPage(page - 1); refresh(); }}>이전</button>
            <span className="text-sm tabular-nums" aria-live="polite">{page}페이지</span>
            <button type="button" className="btn btn-outline btn-sm" disabled={loading || rows.length <= CATALOG_REPORT_PAGE_SIZE} onClick={() => { setPage(page + 1); refresh(); }}>다음</button>
        </nav>
    </>;
}

function History({ onChange, placeIds }: { onChange: () => Promise<void>; placeIds?: readonly string[] }) {
    const confirm = useConfirm();
    const [cursors, setCursors] = useState<number[]>([]);
    const [busy, setBusy] = useState(false);
    const cursor = cursors.at(-1);
    const fetchRows = useCallback(() => listCatalogHistory(cursor, placeIds), [cursor, placeIds]);
    const { rows, error, loading, refresh, setError } = useWorkspaceRows(fetchRows);
    async function undo(row: CatalogHistory) {
        if (!await confirm({ title: `‘${row.place_name}’의 이 변경을 되돌릴까요?`,
            message: row.before_fields ? '변경된 항목을 이전 값으로 복원합니다.' : '이 작업으로 추가한 비공개 장소를 휴지통에 옮깁니다.',
            confirmLabel: '되돌리기' })) return;
        setBusy(true);
        setError('');
        try { await undoCatalogHistory(row.id); refresh(); await onChange(); }
        catch (problem) { setError(errorMessage(problem, '되돌리지 못했습니다.')); }
        finally { setBusy(false); }
    }
    return <>
        <Feedback error={error} loading={loading} empty={!rows.length} />
        <ul className="grid gap-2">{rows.map(row => <li key={row.id}>
            <details className="rounded-lg border border-line p-3">
                <summary className="cursor-pointer font-semibold">{row.place_name} · {row.undone_at ? '되돌림 완료' : row.before_fields ? '항목 변경' : '새 장소 등록'}</summary>
                <p className="mt-2 text-xs text-muted">{dateLabel(row.created_at)} · {row.actor ?? '계정 정보 없음'}</p>
                <dl className="my-2 grid gap-2 text-sm">{Object.entries(row.after_fields).map(([key, value]) =>
                    <div key={key} className="border-t border-line pt-1 break-words">
                        <dt className="font-semibold">{catalogImportFields.find(field => field.keys.some(fieldKey => fieldKey === key))?.label ?? key}</dt>
                        <dd>{formatCatalogFieldValue(row.before_fields?.[key])} → {formatCatalogFieldValue(value)}</dd>
                    </div>)}</dl>
                {!row.undone_at && <button type="button" className="btn btn-outline" disabled={busy || loading} onClick={() => void undo(row)}>되돌리기</button>}
            </details>
        </li>)}</ul>
        <div className="flex gap-2">
            {cursors.length > 0 && <button type="button" className="btn btn-outline" disabled={loading} onClick={() => {
                setCursors(items => items.slice(0, -1)); refresh();
            }}>이전</button>}
            {rows.length === 50 && <button type="button" className="btn btn-outline" disabled={loading} onClick={() => {
                setCursors(items => [...items, rows.at(-1)!.id]); refresh();
            }}>다음</button>}
        </div>
    </>;
}
