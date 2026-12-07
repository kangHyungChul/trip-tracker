import { CatalogPlaceDetail } from './CatalogPlaceDetail';
import { readCatalogPlaceForm } from '../lib/catalogPlaceForm';
import { PlaceCategoryChips } from './PlaceCategoryChips';
import { Disclosure } from './common';
import { matchesPlaceSearch, placeSearchKeyword } from '../lib/placeSearchText';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { Modal, ModalHead } from './Modal';
import { deleteCatalogPlace, importCatalogDrafts, loadCatalogAdmin, publishCatalogDraft, readPublishedPlace, saveCatalogDraft, unpublishCatalogPlace } from '../lib/catalogAdmin';
import { categoryMatches } from '../lib/placeCategories';
import { errorMessage } from '../lib/errors';
import { catalogDraftsFromTrip, type CatalogPlace, type PlaceDraft } from '../lib/placeCatalog';
import { catalogPublication, type CatalogPublication } from '../lib/catalogPublication';
import { useToast } from '../hooks/useToast';
import { useConfirm } from '../hooks/useConfirm';
import { LoadingSkeleton } from './LoadingSkeleton';
import { CatalogAdminList, PublicationStatus, publicationLabels } from './CatalogAdminList';
import { PlaceMapLayout, usePlaceSheetLayout } from './PlaceMapLayout';
import { CatalogPlacesMap } from './CatalogPlacesMap';
import { CatalogRegionFilters } from './CatalogRegionFilters';
import { ManageCatalogRegions } from './ManageCatalogRegions';
import { useCatalogRegions } from '../hooks/useCatalogRegions';
import { ALL_CATALOG_REGIONS, groupCatalogPlaces, matchesCatalogRegion } from '../lib/catalogRegions';
import { CatalogPlaceFields } from './CatalogPlaceFields';

const blank = { name: '', local_name: '', aliases: '', category: 'sightseeing', lat: null, lng: null,
    address: '', description: '', hours: '', website: '', review_note: '' } satisfies Omit<PlaceDraft, 'id'>;

const publicationHelp = {
    draft: '초안이 저장되어 있습니다. 공개하면 사용자 화면에 표시됩니다.',
    published: '저장된 내용이 사용자 화면에 반영되어 있습니다.',
    pending: '사용자 화면에는 이전 내용이 표시됩니다. 저장한 변경사항을 공개할 수 있습니다.',
};

export function CatalogAdmin() {
    const compact = usePlaceSheetLayout();
    const { regions } = useCatalogRegions();
    const [manageRegions, setManageRegions] = useState(false);
    const toast = useToast();
    const confirm = useConfirm();
    const [drafts, setDrafts] = useState<PlaceDraft[]>([]);
    const [published, setPublished] = useState<CatalogPlace[]>([]);
    const [selection, setSelection] = useState('');
    const [listReveal, setListReveal] = useState(0);
    const [focusVersion, setFocusVersion] = useState(0);
    const [region, setRegion] = useState(ALL_CATALOG_REGIONS);
    const [filter, setFilter] = useState('');
    const [category, setCategory] = useState<string[]>([]);
    const [publication, setPublication] = useState<CatalogPublication[]>([]);
    const [editor, setEditor] = useState<string | null>(null);
    const [editorRevision, setEditorRevision] = useState(0);
    const editorForm = useRef<HTMLFormElement>(null);
    const [dirty, setDirty] = useState(false);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState('');
    const [preview, setPreview] = useState<CatalogPlace>();
    const draft = drafts.find(item => item.id === editor);

    useEffect(() => {
        let active = true;
        void loadCatalogAdmin().then(({ drafts, published }) => {
            if (!active) return;
            setDrafts(drafts);
            setPublished(published);
        }).catch(problem => {
            if (!active) return;
            setNotice(errorMessage(problem, '장소 목록을 불러오지 못했습니다.'));
        }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ?? 'draft';
        const data = new FormData(event.currentTarget);
        if (action === 'preview') {
            try {
                setPreview(readCatalogPlaceForm(data, draft?.id ?? 'preview'));
                setNotice('');
            } catch (problem) {
                setNotice(errorMessage(problem, '미리보기를 열지 못했습니다.'));
            }
            return;
        }
        setBusy(true);
        setNotice('');
        let draftSaved = false;
        let publishCompleted = false;
        try {
            if (action === 'delete') {
                if (!draft || !await confirm({
                    title: `‘${draft.name}’을(를) 삭제할까요?`,
                    message: '초안과 공개된 장소가 함께 지워지며 되돌릴 수 없습니다.\n이미 여행에 담긴 일정·후보는 그대로 남습니다.',
                    confirmLabel: '삭제', danger: true,
                })) return;
                await deleteCatalogPlace(draft.id);
                setDrafts(items => items.filter(item => item.id !== draft.id));
                setPublished(items => items.filter(item => item.id !== draft.id));
                setSelection(current => current === draft.id ? '' : current);
                setDirty(false);
                setEditor(null);
                toast('장소를 삭제했습니다.');
                return;
            }
            if (action === 'archive') {
                if (!draft || !await confirm({ title: '이 장소를 공개 목록에서 숨길까요?', confirmLabel: '공개 중단', danger: true })) return;
                await unpublishCatalogPlace(draft.id);
                setPublished(items => items.filter(item => item.id !== draft.id));
                setEditor(null);
                toast('공개를 중단했습니다. 초안은 보관했습니다.');
                return;
            }
            const input = readCatalogPlaceForm(data, draft?.id ?? crypto.randomUUID());
            const working = await saveCatalogDraft(input);
            draftSaved = true;
            setDrafts(items => [...items.filter(item => item.id !== working.id), working]
                .sort((a, b) => a.name.localeCompare(b.name, 'ko')));
            setSelection(working.id);
            setEditor(working.id);
            setDirty(false);
            if (action === 'publish') {
                await publishCatalogDraft(input.id);
                publishCompleted = true;
                const publishedPlace = await readPublishedPlace(input.id);
                setPublished(items => [...items.filter(item => item.id !== input.id), publishedPlace]);
            }
            setEditor(null);
            toast(action === 'publish' ? '사용자 화면에 장소를 공개했습니다.' : '초안을 저장했습니다.');
        } catch (problem) {
            setNotice(publishCompleted ? '공개는 완료됐지만 현재 공개 내용을 확인하지 못했습니다. 화면을 새로고침해 확인해 주세요.'
                : draftSaved ? '초안은 저장됐지만 공개하지 못했습니다. ' + errorMessage(problem, '다시 시도해 주세요.')
                    : errorMessage(problem, '장소를 저장하지 못했습니다.'));
        } finally {
            setBusy(false);
        }
    }

    async function importDrafts(file: File) {
        setBusy(true);
        setNotice('');
        try {
            const places = catalogDraftsFromTrip(JSON.parse(await file.text()), drafts);
            if (!places.length) {
                toast('새로 가져올 장소가 없습니다.');
                return;
            }
            const imported = await importCatalogDrafts(places);
            setDrafts(items => [...items, ...imported].sort((a, b) => a.name.localeCompare(b.name, 'ko')));
            toast(places.length + '곳을 비공개 초안으로 가져왔습니다.');
        } catch (problem) {
            setNotice(errorMessage(problem, '여행 JSON에서 장소를 가져오지 못했습니다.'));
        } finally {
            setBusy(false);
        }
    }


    const place = draft ?? blank;
    const selected = drafts.find(item => item.id === selection);
    const bias = selected?.lat != null && selected.lng != null ? { lat: selected.lat, lng: selected.lng } : undefined;
    const publications = useMemo(() => {
        const live = new Map(published.map(item => [item.id, item]));
        return new Map(drafts.map(item => [item.id, catalogPublication(item, live.get(item.id))]));
    }, [drafts, published]);
    const editorStatus = draft ? publications.get(draft.id) ?? 'draft' : undefined;
    const query = placeSearchKeyword(filter);
    const visibleDrafts = useMemo(() => drafts.filter(item => {
        return categoryMatches(item.category, category)
            && matchesCatalogRegion(item, region, regions)
            && (!publication.length || publication.some(status => status === publications.get(item.id)))
            && matchesPlaceSearch(query, [item.name, item.local_name, item.aliases, item.address]);
    }), [drafts, publications, category, publication, query, region, regions]);
    const groupedDrafts = useMemo(() => groupCatalogPlaces(visibleDrafts, regions), [visibleDrafts, regions]);
    const counts = { all: drafts.length, draft: 0, published: 0, pending: 0 };
    for (const state of publications.values()) counts[state] += 1;
    const filtered = Boolean(query || category.length || region.region || publication.length);

    function focusPlace(id: string) {
        setSelection(id);
        setFocusVersion(version => version + 1);
    }

    function openEditor(id: string) {
        setEditor(id);
        setDirty(false);
        setPreview(undefined);
        setNotice('');
    }

    async function closeEditor() {
        if (preview) { setPreview(undefined); return; }
        if (busy || (dirty && !await confirm({ title: '저장하지 않은 변경사항을 버릴까요?', confirmLabel: '변경사항 버리기', danger: true }))) return;
        setEditor(null);
        setNotice('');
    }

    async function resetEditor() {
        if (!dirty || !await confirm({ title: '저장하지 않은 변경사항을 초기화할까요?', confirmLabel: '초기화', danger: true })) return;
        setEditorRevision(version => version + 1);
        setDirty(false);
        setNotice('');
        requestAnimationFrame(() => editorForm.current?.querySelector<HTMLInputElement>('input[name="name"]')?.focus());
    }

    const field = 'place-field min-w-0 text-sm text-ink';
    const labelClass = 'place-field-label';

    const feedback = notice && (
        <div role="alert" className="flex items-start justify-between gap-2 rounded-lg border border-danger/25 bg-danger/5 px-4 py-2.5 text-sm text-danger">
            <p>{notice}</p>
            <button type="button" className="shrink-0 rounded p-1" aria-label="오류 안내 닫기" onClick={() => setNotice('')}><X className="size-4" /></button>
        </div>
    );

    const publicationFilters = (
            <div role="group" aria-label="공개 상태 필터" className={compact
                ? 'flex min-w-0 gap-2 overflow-x-auto'
                : 'mb-3 grid min-w-0 shrink-0 grid-cols-4 gap-2'}>
                {(['all', 'draft', 'published', 'pending'] as const).map(value => {
                    const active = value === 'all' ? !publication.length : publication.includes(value);
                    return <button key={value} type="button" aria-pressed={active} disabled={loading}
                        className={`flex items-center justify-between gap-2 border text-left hover:bg-bg ${compact ? 'min-h-11 shrink-0 rounded-full px-3' : 'min-w-0 rounded-xl px-4 py-2.5'} ${active ? 'border-primary bg-primary-soft' : 'border-line bg-paper'}`}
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
            {!compact && publicationFilters}
            {feedback && editor === null && <div className="mb-4 shrink-0 max-md:mx-3">{feedback}</div>}

            <PlaceMapLayout label="관리할 장소 목록" map={<>
                {loading ? <LoadingSkeleton label="관리 지도 불러오는 중" shape="map" className="h-full bg-bg p-3" /> : <CatalogPlacesMap places={visibleDrafts} selectedId={selection} onSelect={id => { setSelection(id); setListReveal(version => version + 1); }} focusVersion={focusVersion} label="관리 장소 지도" className="h-full" />}
            </>} heading={
                    <header className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-3 md:p-4">
                        <h2 className="font-semibold">장소 목록 <span className="text-sm font-normal text-muted">{loading ? '' : visibleDrafts.length}</span></h2>
                        <button type="button" className="btn min-h-11 shrink-0 px-2 text-primary-ink max-md:hover:underline md:bg-primary md:px-3 md:text-white md:hover:bg-primary-hover" disabled={busy || loading} onClick={() => openEditor('')}>
                            <Plus className="size-4" aria-hidden="true" />새 장소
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
                        <div className="flex flex-wrap gap-x-4">
                            <button type="button" className="btn btn-text min-h-11" onClick={() => setManageRegions(true)}>지역 관리</button>
                            <label className="relative inline-flex rounded-lg focus-within:ring-2 focus-within:ring-primary">
                                <span className="btn btn-text min-h-11 pointer-events-none">JSON 가져오기</span>
                                <input className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed" aria-label="여행 JSON에서 장소 가져오기"
                                    type="file" accept=".json,application/json" disabled={busy || loading}
                                    onChange={event => {
                                        const file = event.currentTarget.files?.[0];
                                        event.currentTarget.value = '';
                                        if (file) void importDrafts(file);
                                    }} />
                            </label>
                        </div>
                    </div>

                    {loading ? <LoadingSkeleton label="관리자 장소 목록 불러오는 중" count={6} className="p-2" /> : (
                        <CatalogAdminList groups={groupedDrafts} selection={selection} publications={publications} busy={busy} reveal={listReveal}
                            onSelect={focusPlace} onEdit={id => { focusPlace(id); openEditor(id); }} />
                    )}
                    {!loading && !visibleDrafts.length && <div className="grid justify-items-start gap-2 p-4 text-sm text-muted">
                        <p>{filtered ? '조건에 맞는 장소가 없습니다.' : '등록된 장소가 없습니다.'}</p>
                        {filtered && <button type="button" className="btn btn-outline btn-mini" onClick={() => { setFilter(''); setCategory([]); setRegion(ALL_CATALOG_REGIONS); setSelection(''); setPublication([]); }}>필터 초기화</button>}
                    </div>}
            </PlaceMapLayout>

            {manageRegions && <ManageCatalogRegions onClose={() => setManageRegions(false)} />}
            <Modal open={editor !== null} onClose={closeEditor} onCancel={closeEditor} labelledBy="catalog-editor-title">
                <form ref={editorForm} key={`${editor}:${editorRevision}`} onChange={() => setDirty(true)} onSubmit={submit}>
                    <ModalHead id="catalog-editor-title" title={draft?.name ?? '새 장소'} subtitle={editorStatus ? <PublicationStatus state={editorStatus} /> : '아직 저장되지 않은 장소'} onClose={closeEditor} />
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-bg px-4 py-3 text-sm sm:px-5">
                        <p className="text-muted">{dirty ? '편집 중인 변경사항이 있습니다.' : editorStatus ? publicationHelp[editorStatus] : '초안으로 보관하거나 사용자 화면에 공개할 수 있습니다.'}</p>
                        <button type="button" className="btn btn-text" onClick={resetEditor} disabled={busy || !dirty}>변경사항 초기화</button>
                    </div>
                    <div hidden={Boolean(preview)}>
                    <fieldset disabled={busy} className="grid gap-6 p-4 sm:p-5">
                        <CatalogPlaceFields place={place} bias={bias} onChange={() => setDirty(true)} />
                        <Disclosure title="추가 정보">
                            <div className="mt-4 grid gap-3">
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {([['local_name', '현지어 이름', 250], ['aliases', '검색 별칭', 1000], ['website', '공식 링크', 2000]] as const).map(([name, label, maxLength]) => (
                                        <label key={name} className={labelClass}>{label}
                                            <input className={field} name={name} defaultValue={place[name]} maxLength={maxLength} type={name === 'website' ? 'url' : 'text'} />
                                        </label>
                                    ))}
                                </div>
                                {([['description', '공개 소개', 3000], ['hours', '영업시간', 1000], ['review_note', '관리자 메모 (비공개)', 3000]] as const).map(([name, label, maxLength]) => (
                                    <label key={name} className={labelClass}>{label}
                                        <textarea className={field} name={name} defaultValue={place[name]} maxLength={maxLength} rows={2} />
                                    </label>
                                ))}
                            </div>
                        </Disclosure>
                    </fieldset>
                    </div>
                    {preview && <section aria-label="공개 미리보기" className="grid gap-4 p-5">
                        <h3 className="font-semibold">{preview.name} · 공개 미리보기</h3>
                        <CatalogPlaceDetail place={preview} />
                    </section>}
                    <footer className="sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 rounded-b-xl border-t border-line bg-paper p-3 sm:p-4 [&>button]:min-h-10">
                        {feedback && <div className="w-full">{feedback}</div>}
                        {preview ? <button type="button" className="btn btn-outline" onClick={() => setPreview(undefined)}>편집으로 돌아가기</button> : <>
                        <button className="btn btn-outline" value="draft" disabled={busy}>초안 저장</button>
                        <button className="btn btn-outline" value="preview" disabled={busy}>미리보기</button>
                        <button className="btn btn-primary" value="publish" disabled={busy}>{editorStatus && editorStatus !== 'draft' ? '변경사항 공개' : '공개하기'}</button>
                        {draft && <div className="mr-auto flex flex-wrap gap-1 sm:order-first">
                            <button className="btn btn-ghost text-danger hover:bg-danger-soft" value="delete" formNoValidate disabled={busy}>삭제</button>
                            {editorStatus && editorStatus !== 'draft' && <button className="btn btn-ghost text-muted" value="archive" formNoValidate disabled={busy}>공개 중단</button>}
                        </div>}
                        </>}
                    </footer>
                </form>
            </Modal>


        </>
    );
}
