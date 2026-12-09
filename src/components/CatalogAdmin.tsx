import { PlaceCategoryChips } from './PlaceCategoryChips';
import { matchesPlaceSearch, placeSearchKeyword } from '../lib/placeSearchText';
import { useEffect, useMemo, useState } from 'react';
import { closeUrlPanel, isRegion, isStringList, NO_FILTERS, useUrlJson, useUrlText } from '../hooks/useHashRoute';
import { ArrowUpRight, ClipboardList, Plus, Search, X } from 'lucide-react';
import { categoryMatches } from '../lib/placeCategories';
import { errorMessage } from '../lib/errors';
import type { PlaceDraft } from '../lib/placeCatalog';
import { publicationLabels, type CatalogPublication } from '../lib/catalogPublication';
import { useToast } from '../hooks/useToast';
import { useConfirm } from '../hooks/useConfirm';
import { useCatalogAdminData } from '../hooks/useCatalogAdminData';
import { LoadingSkeleton } from './LoadingSkeleton';
import { CatalogAdminList } from './CatalogAdminList';
import { CatalogPlaceEditor } from './CatalogPlaceEditor';
import { CatalogAdminTools, CatalogListActions, type CatalogExport } from './CatalogAdminTools';
import { PlaceMapLayout, usePlaceSheetLayout } from './PlaceMapLayout';
import type { SheetSnap } from './BottomSheet';
import { CatalogPlacesMap } from './CatalogPlacesMap';
import { CatalogRegionFilters } from './CatalogRegionFilters';
import { ManageCatalogRegions } from './ManageCatalogRegions';
import { ManageCatalogCategories } from './ManageCatalogCategories';
import { CatalogResearchPromptDialog } from './CatalogResearchPromptDialog';
import { useCatalogCategories } from '../hooks/useCatalogCategories';
import { CatalogCoordinateCorrection } from './CatalogCoordinateCorrection';
import { CatalogTrashDialog } from './CatalogTrashDialog';
import { CatalogImportDialog } from './CatalogImportDialog';
import { CatalogAdminDashboard } from './CatalogAdminDashboard';
import { CatalogWorkspaceDialog } from './CatalogWorkspaceDialog';
import { useCatalogAdminPanels } from '../hooks/useCatalogAdminPanels';
import { CatalogBulkEditDialog } from './CatalogBulkEditDialog';
import { CatalogMergeDialog } from './CatalogMergeDialog';
import { downloadCatalogBackup, downloadCatalogExcel, downloadCatalogJson } from '../lib/catalogExport';
import { useCatalogRegions } from '../hooks/useCatalogRegions';
import { ALL_CATALOG_REGIONS, groupCatalogPlaces, matchesCatalogRegion } from '../lib/catalogRegions';
import { completeNewPlaceReport, setCatalogClosure } from '../lib/catalogWorkspace';
import type { CatalogReport } from '../lib/catalogWorkspace';

export function CatalogAdmin({ email }: { email?: string }) {
    const compact = usePlaceSheetLayout();
    const { regions } = useCatalogRegions();
    const categoryGroups = useCatalogCategories();
    const { panel, task, dashboardOpen, taskBackTo, openPanel, openTask, closePanel, closeTask } = useCatalogAdminPanels();
    const toast = useToast();
    const confirm = useConfirm();
    const [notice, setNotice] = useState('');
    const { drafts, published, trashed, merged, reload, loading, publications, counts, save, unpublish, remove, correctCoordinates } = useCatalogAdminData({ onLoadError: setNotice });
    const [selection, setSelection] = useUrlText('place');
    const [listReveal, setListReveal] = useState(0);
    const [focusVersion, setFocusVersion] = useState(0);
    const [bottomInset, setBottomInset] = useState(0);
    const [snap, setSnap] = useState<SheetSnap>('half');
    const [region, setRegion] = useUrlJson('region', ALL_CATALOG_REGIONS, isRegion, true);
    const [filter, setFilter] = useUrlText('q', '', true);
    const [category, setCategory] = useUrlJson<string[]>('categories', NO_FILTERS, isStringList, true);
    const [publication, setPublication] = useUrlJson<CatalogPublication[]>('publication', NO_FILTERS as CatalogPublication[], isStringList, true);
    /** 편집 창에 연 장소 ID ('' 은 새 장소, null 은 닫힘) */
    const [requestedEditor, setUrlEditor] = useUrlJson<string | null>('edit', null, value => typeof value === 'string' && !!value);
    const [newEditor, setNewEditor] = useState(false);
    const editor = newEditor ? '' : drafts.some(item => item.id === requestedEditor) ? requestedEditor : null;
    function setEditor(id: string | null) {
        setNewEditor(id === '');
        if (id === null) closeUrlPanel('edit');
        else if (id) setUrlEditor(id);
    }
    const [proposedPlace, setProposedPlace] = useState<CatalogReport>();
    useEffect(() => {
        const clear = () => { setNewEditor(false); setProposedPlace(undefined); };
        window.addEventListener('trip-history-navigation', clear);
        return () => window.removeEventListener('trip-history-navigation', clear);
    }, []);
    const [reportRevision, setReportRevision] = useState(0);
    const [reportCompletionPending, setReportCompletionPending] = useState(false);
    const [busy, setBusy] = useState(false);
    const draft = drafts.find(item => item.id === editor);

    /** 서버 작업 공통: 진행 중 표시와 오류 안내 */
    async function run(task: () => Promise<void>, fallback: string) {
        setBusy(true);
        setNotice('');
        try {
            await task();
        } catch (problem) {
            setNotice(errorMessage(problem, fallback));
        } finally {
            setBusy(false);
        }
    }

    async function saveDraft(input: PlaceDraft, publish: boolean, completeReport: boolean) {
        let saved = false;
        await run(async () => {
            await save(input, publish, working => {
                saved = true;
                setSelection(working.id);
                setEditor(working.id);
            });
            if (proposedPlace && completeReport) {
                try {
                    await completeNewPlaceReport(proposedPlace.id, input.id);
                    setReportRevision(value => value + 1);
                } catch (problem) {
                    setReportCompletionPending(true);
                    throw new Error('장소는 저장됐습니다. 제보 처리 완료만 다시 시도해 주세요. ' + errorMessage(problem));
                }
            }
            setReportCompletionPending(false);
            setEditor(null);
            toast(proposedPlace && completeReport ? '장소를 저장하고 제보를 처리 완료했습니다.'
                : publish ? '사용자 화면에 장소를 공개했습니다.' : '초안을 저장했습니다.');
        }, '장소를 저장하지 못했습니다.');
        return saved;
    }

    async function finishProposal() {
        if (!proposedPlace || !draft) return;
        await run(async () => {
            await completeNewPlaceReport(proposedPlace.id, draft.id);
            setReportCompletionPending(false);
            setReportRevision(value => value + 1);
            setEditor(null);
            toast('저장된 장소를 연결하고 제보를 처리 완료했습니다.');
        }, '제보를 처리 완료하지 못했습니다.');
    }

    async function deleteDraft() {
        if (!draft || !await confirm({
            title: `‘${draft.name}’을(를) 휴지통으로 옮길까요?`,
            message: '장소 탐색에서 숨겨집니다. 여행 일정·후보와 북마크 연결은 유지되며 휴지통에서 복구할 수 있습니다.',
            confirmLabel: '휴지통으로 이동', danger: true,
        })) return;
        await run(async () => {
            await remove(draft.id);
            setSelection(current => current === draft.id ? '' : current);
            setEditor(null);
            toast('장소를 휴지통으로 옮겼습니다.');
        }, '장소를 삭제하지 못했습니다.');
    }

    async function archiveDraft() {
        if (!draft || !await confirm({ title: '이 장소를 공개 목록에서 숨길까요?', confirmLabel: '공개 중단', danger: true })) return;
        await run(async () => {
            await unpublish(draft.id);
            setEditor(null);
            toast('공개를 중단했습니다. 초안은 보관했습니다.');
        }, '공개를 중단하지 못했습니다.');
    }

    async function toggleClosure() {
        if (!draft) return;
        const closed = !draft.closed_at;
        if (!await confirm({
            title: closed ? '폐업한 장소로 표시할까요?' : '폐업 표시를 해제할까요?',
            message: closed ? '장소 탐색에서 숨기고 기존 일정과 북마크에 폐업으로 표시합니다.' : '기존 공개 상태에 따라 장소 탐색에 다시 표시됩니다.',
            confirmLabel: closed ? '폐업 표시' : '표시 해제',
        })) return;
        await run(async () => {
            await setCatalogClosure(draft.id, closed);
            await reload();
            toast(closed ? '폐업으로 표시했습니다.' : '폐업 표시를 해제했습니다.');
        }, '폐업 상태를 바꾸지 못했습니다.');
    }

    const selected = drafts.find(item => item.id === selection);
    const bias = selected?.lat != null && selected.lng != null ? { lat: selected.lat, lng: selected.lng } : undefined;
    const editorStatus = draft ? publications.get(draft.id) ?? 'draft' : undefined;
    const query = placeSearchKeyword(filter);
    const visibleDrafts = useMemo(() => drafts.filter(item => {
        return categoryMatches(item.category, category, categoryGroups)
            && matchesCatalogRegion(item, region, regions)
            && (!publication.length || publication.some(status => status === publications.get(item.id)))
            && matchesPlaceSearch(query, [item.name, item.local_name, item.aliases, item.address]);
    }), [drafts, publications, category, publication, query, region, regions, categoryGroups]);
    const groupedDrafts = useMemo(() => groupCatalogPlaces(visibleDrafts, regions), [visibleDrafts, regions]);
    const filtered = Boolean(query || category.length || region.region || publication.length);

    function focusPlace(id: string) {
        setSelection(id);
        setFocusVersion(version => version + 1);
    }

    function openEditor(id: string) {
        setProposedPlace(undefined);
        setReportCompletionPending(false);
        setEditor(id);
        setNotice('');
    }

    const field = 'place-field min-w-0 text-sm text-ink';

    const feedback = notice && (
        <div role="alert" className="flex items-start justify-between gap-2 rounded-lg border border-danger/25 bg-danger/5 px-4 py-2.5 text-sm text-danger">
            <p>{notice}</p>
            <button type="button" className="shrink-0 rounded p-1" aria-label="오류 안내 닫기" onClick={() => setNotice('')}><X className="size-4" /></button>
        </div>
    );

    function exportVisible(format: CatalogExport) {
        void run(async () => {
            const places = groupedDrafts.flatMap(group => group.places);
            if (format === 'trip-json') downloadCatalogJson(places);
            else if (format === 'backup') downloadCatalogBackup(places, published);
            else await downloadCatalogExcel(groupedDrafts, publications);
        }, '장소 목록을 내보내지 못했습니다.');
    }

    const publicationFilters = (
            <div role="group" aria-label="공개 상태 필터" className={compact
                ? 'flex min-w-0 gap-2 overflow-x-auto'
                : 'mb-3 grid min-w-0 shrink-0 grid-cols-4 gap-2'}>
                {(['all', 'draft', 'published', 'pending'] as const).map(value => {
                    const active = value === 'all' ? !publication.length : publication.includes(value);
                    return <button key={value} type="button" aria-pressed={active} disabled={loading}
                        className={`flex items-center justify-between gap-2 border text-left hover:bg-bg ${compact ? 'min-h-10 shrink-0 rounded-full px-3' : 'min-w-0 rounded-xl px-4 py-2.5'} ${active ? 'border-primary bg-primary-soft' : 'border-line bg-paper'}`}
                        onClick={() => setPublication(current => value === 'all' ? [] : current.includes(value)
                            ? current.filter(status => status !== value) : [...current, value])}>
                        <span className="min-w-0 text-xs font-semibold wrap-anywhere sm:text-sm">{value === 'all' ? '전체 장소' : publicationLabels[value]}</span>
                        <span className={`shrink-0 font-semibold tabular-nums ${compact ? 'text-xs' : 'text-lg'}`}>{loading ? '–' : counts[value]}</span>
                    </button>;
                })}
            </div>
    );

    return (
        <>
            <header className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 pt-3 md:mb-5 md:px-0 md:pt-0">
                <div className="min-w-0">
                    <h1 className="text-xl font-bold md:text-3xl">장소 관리</h1>
                    {email && <p className="mt-1 hidden wrap-anywhere text-sm text-muted md:block">{email}</p>}
                </div>
                <div className="ml-auto flex flex-wrap items-center justify-end gap-0.5">
                    <button type="button" className="btn min-h-10 gap-1.5 rounded-lg px-2.5 text-sm hover:bg-sunken" onClick={() => openPanel({ type: 'dashboard' })}>
                        <ClipboardList className="size-4" aria-hidden="true" />작업 현황
                    </button>
                    <CatalogAdminTools trashCount={trashed.length} onAction={action => {
                        if (action === 'regions' || action === 'categories' || action === 'trash') openPanel({ type: action });
                        else openTask({ type: 'workspace', section: action });
                    }} />
                    <a className="btn min-h-10 gap-1 rounded-lg px-2.5 text-sm text-muted hover:bg-sunken" href="#/places">
                        장소 탐색 <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </a>
                </div>
            </header>
            {!compact && publicationFilters}
            {feedback && editor === null && <div className="mb-4 shrink-0 max-md:mx-3">{feedback}</div>}

            <PlaceMapLayout label="관리할 장소 목록" onBottomInsetChange={setBottomInset} sheet={{ snap, onSnapChange: setSnap }} map={<>
                {loading ? <LoadingSkeleton label="관리 지도 불러오는 중" shape="map" className="h-full bg-bg p-3" /> :
                    <CatalogPlacesMap places={visibleDrafts} selectedId={selection} onSelect={id => {
                        if (compact && snap === 'peek') setSnap('half');
                        focusPlace(id);
                        setListReveal(version => version + 1);
                    }} focusVersion={focusVersion} bottomInset={bottomInset} label="관리 장소 지도" className="h-full" />}
            </>} heading={
                    <header className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-3 md:p-4">
                        <h2 className="font-semibold">장소 목록</h2>
                        <button type="button" className="btn min-h-10 shrink-0 px-2 text-primary-ink max-md:hover:underline md:bg-primary md:px-3 md:text-white md:hover:bg-primary-hover" disabled={busy || loading} onClick={() => openEditor('')}>
                            <Plus className="size-4" aria-hidden="true" />장소 추가
                        </button>
                    </header>
            }>
                    <div className="grid gap-3 border-b border-line px-3 py-3 md:p-4">
                        <label className="relative">
                            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted" aria-hidden="true" />
                            <input type="search" aria-label="장소 검색" placeholder="이름·현지어·주소 검색"
                                className={field + ' pl-8'} value={filter} onChange={event => setFilter(event.target.value)} />
                        </label>
                        {compact && publicationFilters}
                        <CatalogRegionFilters value={region} onChange={value => { setRegion(value); setSelection(''); }} />
                        <PlaceCategoryChips value={category} onChange={setCategory} scroll />
                    </div>
                    <CatalogListActions count={visibleDrafts.length} filtered={filtered} loading={loading} busy={busy || loading}
                        canMerge={visibleDrafts.length > 0 && drafts.length >= 2}
                        onBulk={() => openPanel({ type: 'bulk' })}
                        onCorrect={() => openPanel({ type: 'correction' })}
                        onMerge={() => openPanel({ type: 'merge', pair: [visibleDrafts.some(place => place.id === selection) ? selection
                            : visibleDrafts.length === 1 ? visibleDrafts[0].id : '', ''] })}
                        onExport={exportVisible}
                        onImport={() => openPanel({ type: 'import' })}
                        onResearch={() => openPanel({ type: 'research' })} />

                    {loading ? <LoadingSkeleton label="관리자 장소 목록 불러오는 중" count={6} className="p-2" /> : (
                        <CatalogAdminList groups={groupedDrafts} selection={selection} publications={publications} busy={busy} reveal={listReveal}
                            onSelect={focusPlace} onEdit={id => { focusPlace(id); openEditor(id); }} />
                    )}
                    {!loading && !visibleDrafts.length && <div className="grid justify-items-start gap-2 p-4 text-sm text-muted">
                        <p>{filtered ? '조건에 맞는 장소가 없습니다.' : '등록된 장소가 없습니다.'}</p>
                        {filtered && <button type="button" className="btn btn-outline btn-mini" onClick={() => { setFilter(''); setCategory([]); setRegion(ALL_CATALOG_REGIONS); setSelection(''); setPublication([]); }}>필터 초기화</button>}
                    </div>}
            </PlaceMapLayout>

            {panel?.type === 'regions' && <ManageCatalogRegions onClose={closePanel} />}
            {panel?.type === 'categories' && <ManageCatalogCategories onClose={closePanel} />}
            {panel?.type === 'trash' && <CatalogTrashDialog places={trashed} onClose={closePanel} onChange={reload} />}
            {panel?.type === 'import' && <CatalogImportDialog drafts={[...drafts, ...trashed, ...merged]} regions={regions} onClose={closePanel} onChange={reload} />}
            {panel?.type === 'research' && <CatalogResearchPromptDialog regions={regions} categories={categoryGroups}
                initial={region} onClose={closePanel} />}
            {dashboardOpen && <CatalogAdminDashboard drafts={drafts} trashed={trashed} publications={publications} onClose={closePanel}
                taskOpen={Boolean(task || editor !== null)}
                onEdit={id => { focusPlace(id); openEditor(id); }}
                onMerge={(first, second) => openTask({ type: 'merge', pair: [first, second] })}
                onReports={placeIds => openTask({ type: 'workspace', section: 'reports', placeIds })}
                onHistory={placeIds => openTask({ type: 'workspace', section: 'history', placeIds })}
                onFailures={placeIds => openTask({ type: 'workspace', section: 'failures', placeIds })}
                onCorrect={placeIds => openTask({ type: 'correction', placeIds })} />}
            {task?.type === 'correction' && <CatalogCoordinateCorrection drafts={task.placeIds ? drafts.filter(place => task.placeIds?.includes(place.id)) : visibleDrafts}
                onClose={closeTask} backTo={taskBackTo} onApply={correctCoordinates} />}
            {task?.type === 'workspace' && <CatalogWorkspaceDialog key={task.section} section={task.section} placeIds={task.placeIds}
                places={drafts} reportRevision={reportRevision} onClose={closeTask} backTo={taskBackTo} onCatalogChange={reload}
                onNewReport={report => { openEditor(''); setProposedPlace(report); }}
                onEdit={id => {
                    if (!drafts.some(item => item.id === id)) { toast('장소가 휴지통에 있거나 삭제되었습니다.'); return; }
                    focusPlace(id); openEditor(id);
                }} />}
            {panel?.type === 'bulk' && <CatalogBulkEditDialog places={visibleDrafts} onClose={closePanel} onChange={reload} />}
            {task?.type === 'merge' && <CatalogMergeDialog places={drafts} initial={task.pair} onClose={closeTask} backTo={taskBackTo} onChange={reload} />}
            <CatalogPlaceEditor editorId={editor} draft={draft} proposal={editor !== null ? proposedPlace : undefined} status={editorStatus} bias={bias} busy={busy} feedback={feedback}
                onNotice={setNotice} onClose={() => { setEditor(null); setProposedPlace(undefined); setNotice(''); }}
                onSave={saveDraft} onDelete={() => void deleteDraft()} onArchive={() => void archiveDraft()} onToggleClosure={() => void toggleClosure()}
                onFinishProposal={editor !== null && reportCompletionPending ? () => void finishProposal() : undefined} />


        </>
    );
}
