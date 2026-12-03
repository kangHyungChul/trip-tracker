import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Pencil, Plus, Search } from 'lucide-react';
import { Modal, ModalHead } from './Modal';
import { getMemberClient } from '../lib/memberAuth';
import { isStopIcon } from '../lib/stopIcons';
import { categoryMatches, placeCategoryLabel, PLACE_CATEGORIES } from '../lib/placeCategories';
import { errorMessage } from '../lib/errors';
import { catalogDraftsFromTrip, catalogPlaceMarker, type PlaceDraft } from '../lib/placeCatalog';
import { LoadingSkeleton } from './LoadingSkeleton';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';
import { CatalogPlacesMap } from './CatalogPlacesMap';
import { CatalogPlaceFields } from './CatalogPlaceFields';
import { categoryPlaceFields, hasCatalogMenu, readCatalogMenuForm, type CatalogDetails } from '../lib/catalogDetails';

const blank = { name: '', local_name: '', aliases: '', category: 'sightseeing', lat: null, lng: null,
    address: '', description: '', hours: '', website: '', review_note: '' } satisfies Omit<PlaceDraft, 'id'>;
export function CatalogAdmin() {
    const [drafts, setDrafts] = useState<PlaceDraft[]>([]);
    const [published, setPublished] = useState<string[]>([]);
    const [selection, setSelection] = useState('');
    const [filter, setFilter] = useState('');
    const [category, setCategory] = useState('');
    const [publication, setPublication] = useState<'all' | 'published' | 'private'>('all');
    const [editor, setEditor] = useState<string | null>(null);
    const [editorRevision, setEditorRevision] = useState(0);
    const editorForm = useRef<HTMLFormElement>(null);
    const [dirty, setDirty] = useState(false);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState(false);
    const [preview, setPreview] = useState<Pick<PlaceDraft, 'name' | 'local_name' | 'address' | 'description' | 'hours'>>();
    const draft = drafts.find(item => item.id === editor);

    useEffect(() => {
        let active = true;
        void getMemberClient().then(async client => {
            const [working, live] = await Promise.all([
                client.from('catalog_place_drafts').select('*').order('name'),
                client.from('catalog_places').select('id'),
            ]);
            if (working.error || live.error) throw working.error ?? live.error;
            if (!active) return;
            setDrafts(working.data ?? []);
            setPublished((live.data ?? []).map(place => place.id));
        }).catch(problem => {
            if (!active) return;
            setError(true);
            setNotice(errorMessage(problem, '장소 목록을 불러오지 못했습니다.'));
        }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ?? 'draft';
        const data = new FormData(event.currentTarget);
        const value = (key: string) => String(data.get(key) ?? '').trim();
        if (action !== 'archive' && data.has('location_pending')) {
            setError(true);
            setNotice('장소 정보를 가져온 뒤 다시 시도해 주세요.');
            return;
        }
        if (action === 'preview') {
            setPreview({
                name: value('name'), local_name: value('local_name'), address: value('address'),
                description: value('description'), hours: value('hours'),
            });
            return;
        }
        setBusy(true);
        setNotice('');
        setError(false);
        try {
            const client = await getMemberClient();

            if (action === 'archive') {
                if (!draft || !window.confirm('이 장소를 공개 목록에서 숨길까요?')) return;
                const result = await client.from('catalog_places').delete().eq('id', draft.id).select('id').single();
                if (result.error) throw result.error;
                setPublished(ids => ids.filter(id => id !== draft.id));
                setNotice('공개 목록에서 숨겼습니다.');
                return;
            }
            const category = value('category');
            if (!isStopIcon(category)) throw new Error('카테고리를 선택해 주세요.');
            const categoryDetails: CatalogDetails = Object.fromEntries(categoryPlaceFields(category).flatMap(([key]) => {
                const detail = value('detail_' + key);
                return detail ? [[key, detail]] : [];
            }));
            if (hasCatalogMenu(category)) {
                const menu = readCatalogMenuForm(data);
                if (menu.length) categoryDetails.menuItems = menu;
            }
            const icon = value('icon');
            const iconColor = value('icon_color');
            const custom = icon || iconColor || Object.keys(categoryDetails).length || draft?.icon !== undefined;
            const input = {
                ...(custom ? { icon: isStopIcon(icon) ? icon : null, icon_color: iconColor || null, category_details: categoryDetails } : {}),
                id: draft?.id ?? crypto.randomUUID(), name: value('name'), local_name: value('local_name'),
                aliases: value('aliases'), category, address: value('address'),
                lat: value('lat') ? Number(value('lat')) : null, lng: value('lng') ? Number(value('lng')) : null,
                description: value('description'), hours: value('hours'), website: value('website'),
                review_note: value('review_note'),
            };
            const working = await client.from('catalog_place_drafts').upsert(input).select().single<PlaceDraft>();
            if (working.error) throw working.error;
            setDrafts(items => [...items.filter(item => item.id !== working.data.id), working.data]
                .sort((a, b) => a.name.localeCompare(b.name, 'ko')));
            setSelection(working.data.id);
            setEditor(working.data.id);
            setDirty(false);
            if (action === 'publish') {
                const live = await client.rpc('publish_catalog_place', { place_id: input.id });
                if (live.error || !live.data) throw live.error ?? new Error('공개 권한을 확인해 주세요.');
                setPublished(ids => [...new Set([...ids, input.id])]);
            }
            setEditor(null);
            setNotice(action === 'publish' ? '장소를 공개했습니다.' : '초안을 저장했습니다.');
        } catch (problem) {
            setError(true);
            setNotice(errorMessage(problem, '장소를 저장하지 못했습니다.'));
        } finally {
            setBusy(false);
        }
    }

    async function importDrafts(file: File) {
        setBusy(true);
        setError(false);
        setNotice('');
        try {
            const places = catalogDraftsFromTrip(JSON.parse(await file.text()), drafts);
            if (!places.length) {
                setNotice('새로 가져올 장소가 없습니다.');
                return;
            }
            const client = await getMemberClient();
            const result = await client.from('catalog_place_drafts').insert(places).select().returns<PlaceDraft[]>();
            if (result.error) throw result.error;
            setDrafts(items => [...items, ...result.data].sort((a, b) => a.name.localeCompare(b.name, 'ko')));
            setNotice(places.length + '곳을 비공개 초안으로 가져왔습니다.');
        } catch (problem) {
            setError(true);
            setNotice(errorMessage(problem, '여행 JSON에서 장소를 가져오지 못했습니다.'));
        } finally {
            setBusy(false);
        }
    }


    const place = draft ?? blank;
    const selected = drafts.find(item => item.id === selection);
    const bias = selected?.lat != null && selected.lng != null ? { lat: selected.lat, lng: selected.lng } : undefined;
    const liveIds = useMemo(() => new Set(published), [published]);
    const isPublished = draft && liveIds.has(draft.id);
    const query = filter.trim().toLocaleLowerCase('ko');
    const visibleDrafts = useMemo(() => drafts.filter(item => {
        const live = liveIds.has(item.id);
        return categoryMatches(item.category, category)
            && (publication === 'all' || live === (publication === 'published'))
            && [item.name, item.local_name, item.aliases, item.address].some(value => value.toLocaleLowerCase('ko').includes(query));
    }), [drafts, liveIds, category, publication, query]);
    const publishedCount = drafts.filter(item => liveIds.has(item.id)).length;
    const filtered = Boolean(query || category || publication !== 'all');

    function openEditor(id: string) {
        setEditor(id);
        setDirty(false);
        setPreview(undefined);
        setNotice('');
    }

    function closeEditor() {
        if (busy || (dirty && !window.confirm('저장하지 않은 변경사항을 버릴까요?'))) return;
        setEditor(null);
        setNotice('');
    }

    function resetEditor() {
        if (!dirty || !window.confirm('저장하지 않은 변경사항을 초기화할까요?')) return;
        setEditorRevision(version => version + 1);
        setDirty(false);
        setNotice('');
        requestAnimationFrame(() => editorForm.current?.querySelector<HTMLInputElement>('input[name="name"]')?.focus());
    }

    const field = 'w-full min-w-0 rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink';
    const labelClass = 'grid min-w-0 gap-1.5 text-sm font-medium';

    const feedback = notice && (
        <p role={error ? 'alert' : 'status'} className={`rounded-lg border px-4 py-2.5 text-sm ${error ? 'border-danger/25 bg-danger/5 text-danger' : 'border-green/20 bg-light text-accent-ink'}`}>{notice}</p>
    );

    return (
        <>
            <div className="mb-4 grid grid-cols-3 divide-x divide-line overflow-hidden rounded-xl border border-line bg-paper">
                {([
                    ['all', '전체 장소', drafts.length],
                    ['published', '공개', publishedCount],
                    ['private', '비공개', drafts.length - publishedCount],
                ] as const).map(([value, label, count]) => (
                    <button key={value} type="button" aria-pressed={publication === value} disabled={loading}
                        className={`min-w-0 px-3 py-3 text-left hover:bg-bg sm:px-5 ${publication === value ? 'bg-light' : ''}`}
                        onClick={() => setPublication(value)}>
                        <span className="block text-xs text-muted">{label}</span>
                        <span className="mt-1 block text-lg font-semibold tabular-nums sm:text-2xl">{loading ? '–' : count}</span>
                    </button>
                ))}
            </div>

            {feedback && editor === null && <div className="mb-4">{feedback}</div>}

            <div className="grid overflow-hidden rounded-xl border border-line bg-paper lg:grid-cols-[minmax(0,2fr)_minmax(19rem,1fr)]">
                {loading ? <LoadingSkeleton label="관리 지도 불러오는 중" shape="map" className="h-[42dvh] bg-bg p-3 lg:h-[min(70dvh,720px)]" /> : <CatalogPlacesMap places={visibleDrafts} selectedId={selection} onSelect={setSelection} label="관리 장소 지도" className="h-[42dvh] lg:h-[min(70dvh,720px)]" />}
                <section aria-label="관리할 장소 목록" className="flex min-w-0 flex-col border-t border-line lg:h-[min(70dvh,720px)] lg:border-t-0 lg:border-l">
                    <header className="grid gap-3 border-b border-line p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="font-semibold">장소 목록 <span className="text-sm font-normal text-muted">{loading ? '' : visibleDrafts.length}</span></h2>
                            <div className="flex flex-wrap gap-2">
                                <label className="relative inline-flex rounded-lg focus-within:ring-2 focus-within:ring-green">
                                    <span className="btn btn-outline btn-mini pointer-events-none">JSON 가져오기</span>
                                    <input className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed" aria-label="여행 JSON에서 장소 가져오기"
                                        type="file" accept=".json,application/json" disabled={busy || loading}
                                        onChange={event => {
                                            const file = event.currentTarget.files?.[0];
                                            event.currentTarget.value = '';
                                            if (file) void importDrafts(file);
                                        }} />
                                </label>
                                <button type="button" className="btn btn-primary min-h-10 shrink-0 px-3" disabled={busy || loading} onClick={() => openEditor('')}>
                                    <Plus className="size-4" aria-hidden="true" />새 장소
                                </button>
                            </div>
                        </div>
                        <div className="grid gap-3">
                            <label className="relative">
                                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted" aria-hidden="true" />
                                <input type="search" aria-label="장소 검색" placeholder="이름·현지어·주소 검색"
                                    className={field + ' pl-8'} value={filter} onChange={event => setFilter(event.target.value)} />
                            </label>
                            <div role="group" aria-label="장소 카테고리" className="flex flex-wrap gap-1.5">
                                {[{ key: '', label: '전체' }, ...PLACE_CATEGORIES].map(group => (
                                    <button key={group.key} type="button" aria-pressed={category === group.key}
                                        className={category === group.key ? 'rounded-full border border-green bg-light px-3 py-1.5 text-sm font-medium text-accent-ink' : 'rounded-full border border-line bg-paper px-3 py-1.5 text-sm font-medium text-muted hover:text-ink'}
                                        onClick={() => setCategory(group.key)}>{group.label}</button>
                                ))}
                            </div>
                        </div>
                    </header>

                    {loading ? <LoadingSkeleton label="관리자 장소 목록 불러오는 중" count={6} className="p-2" /> : (
                        <ul className="max-h-[55dvh] min-h-0 flex-1 divide-y divide-line overflow-y-auto lg:max-h-none">
                            {visibleDrafts.map(item => <li key={item.id} className="flex items-center gap-1 pr-2">
                                <button type="button" aria-pressed={selection === item.id} disabled={busy}
                                    className={`flex min-w-0 flex-1 items-center gap-3 border-l-2 px-3 py-3 text-left hover:bg-bg ${selection === item.id ? 'border-green bg-light' : 'border-transparent'}`}
                                    onClick={() => setSelection(item.id)}>
                                    <PlaceCategoryIcon {...catalogPlaceMarker(item)} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-semibold">{item.name}</span>
                                        <span className="block truncate text-xs text-muted">{placeCategoryLabel(item.category)}{item.local_name && ' · ' + item.local_name}</span>
                                    </span>
                                    <PublicationStatus published={liveIds.has(item.id)} />
                                </button>
                                <button type="button" className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-bg"
                                    aria-label={item.name + ' 편집'} title="장소 편집" disabled={busy}
                                    onClick={() => { setSelection(item.id); openEditor(item.id); }}><Pencil className="size-4" aria-hidden="true" /></button>
                            </li>)}
                        </ul>
                    )}
                    {!loading && !visibleDrafts.length && <div className="grid justify-items-start gap-2 p-4 text-sm text-muted">
                        <p>{filtered ? '조건에 맞는 장소가 없습니다.' : '등록된 장소가 없습니다.'}</p>
                        {filtered && <button type="button" className="btn btn-outline btn-mini" onClick={() => { setFilter(''); setCategory(''); setPublication('all'); }}>필터 초기화</button>}
                    </div>}
                </section>
            </div>

            <Modal open={editor !== null} onClose={closeEditor} onCancel={closeEditor} labelledBy="catalog-editor-title">
                <form ref={editorForm} key={`${editor}:${editorRevision}`} onChange={() => setDirty(true)} onSubmit={submit}>
                    <ModalHead id="catalog-editor-title" title={draft?.name ?? '새 장소'} subtitle={draft ? <PublicationStatus published={Boolean(isPublished)} /> : '장소 등록'} onClose={closeEditor} />
                    <fieldset disabled={busy} className="grid gap-6 p-4 sm:p-5">
                        <CatalogPlaceFields place={place} bias={bias} onChange={() => setDirty(true)} />
                        <details className="rounded-xl border border-line p-4">
                            <summary className="cursor-pointer text-sm font-semibold">추가 정보</summary>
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
                        </details>
                    </fieldset>
                    <footer className="sticky bottom-0 flex flex-wrap gap-2 rounded-b-xl border-t border-line bg-paper p-3 sm:p-4">
                        {feedback && <div className="w-full">{feedback}</div>}
                        <button className="btn btn-outline" value="draft" disabled={busy}>초안 저장</button>
                        <button className="btn btn-outline" value="preview" disabled={busy}>미리보기</button>
                        <button type="button" className="btn btn-text" onClick={resetEditor} disabled={busy || !dirty}>변경사항 초기화</button>
                        <button className="btn btn-primary" value="publish" disabled={busy}>{isPublished ? '변경사항 공개' : '공개'}</button>
                        {isPublished && <button className="btn btn-outline sm:ml-auto" value="archive" formNoValidate disabled={busy}>공개 중단</button>}
                    </footer>
                </form>
            </Modal>

            <Modal open={Boolean(preview)} onClose={() => setPreview(undefined)} labelledBy="catalog-preview-title">
                {preview && <>
                    <ModalHead id="catalog-preview-title" subtitle="공개 미리보기" title={preview.name} onClose={() => setPreview(undefined)} />
                    <dl className="grid gap-4 p-5 text-sm">
                        {([
                            ['현지어 이름', preview.local_name], ['주소', preview.address],
                            ['소개', preview.description], ['영업시간', preview.hours],
                        ] as const).filter(([, value]) => value).map(([label, value]) => (
                            <div key={label}>
                                <dt className="font-semibold">{label}</dt>
                                <dd className="whitespace-pre-line break-words text-muted">{value}</dd>
                            </div>
                        ))}
                    </dl>
                </>}
            </Modal>
        </>
    );
}

function PublicationStatus({ published }: { published: boolean }) {
    return <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${published ? 'bg-light text-accent-ink' : 'bg-bg text-muted'}`}>
        {published ? '공개' : '비공개'}
    </span>;
}

