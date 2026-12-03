import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Search } from 'lucide-react';
import { Modal, ModalHead } from './Modal';
import { getMemberClient } from '../lib/memberAuth';
import type { PlaceDraft } from '../lib/placeCatalog';
import { STOP_ICON_LABELS } from '../lib/stopIcons';
import { errorMessage } from '../lib/errors';
import { catalogDraftsFromTrip } from '../lib/placeCatalog';
import { LoadingSkeleton } from './LoadingSkeleton';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';
import { CatalogAdminMap } from './CatalogAdminMap';

const blank = { name: '', local_name: '', aliases: '', category: 'sightseeing', lat: null, lng: null,
    address: '', description: '', hours: '', website: '', review_note: '' } satisfies Omit<PlaceDraft, 'id'>;
const textFields = [
    ['name', '장소 이름', 250], ['local_name', '현지어 이름', 250], ['aliases', '검색 별칭', 1000],
    ['address', '주소', 500], ['website', '공식 링크', 2000],
] as const;

export function CatalogAdmin() {
    const [drafts, setDrafts] = useState<PlaceDraft[]>([]);
    const [published, setPublished] = useState<string[]>([]);
    const [selection, setSelection] = useState('');
    const [filter, setFilter] = useState('');
    const [category, setCategory] = useState('');
    const [publication, setPublication] = useState<'all' | 'published' | 'private'>('all');
    const [mobileEditor, setMobileEditor] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState(false);
    const [preview, setPreview] = useState<Pick<PlaceDraft, 'name' | 'local_name' | 'address' | 'description' | 'hours'>>();
    const draft = drafts.find(item => item.id === selection);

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
        if (action === 'preview') {
            setPreview({
                name: value('name'), local_name: value('local_name'), address: value('address'),
                description: value('description'), hours: value('hours'),
            });
            return;
        }
        setMobileEditor(true);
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
            const input = {
                id: draft?.id ?? crypto.randomUUID(), name: value('name'), local_name: value('local_name'),
                aliases: value('aliases'), category: value('category'), address: value('address'),
                lat: value('lat') ? Number(value('lat')) : null, lng: value('lng') ? Number(value('lng')) : null,
                description: value('description'), hours: value('hours'), website: value('website'),
                review_note: value('review_note'),
            };
            const working = await client.from('catalog_place_drafts').upsert(input).select().single<PlaceDraft>();
            if (working.error) throw working.error;
            setDrafts(items => [...items.filter(item => item.id !== working.data.id), working.data]
                .sort((a, b) => a.name.localeCompare(b.name, 'ko')));
            setSelection(working.data.id);
            setDirty(false);
            if (action === 'publish') {
                const live = await client.rpc('publish_catalog_place', { place_id: input.id });
                if (live.error || !live.data) throw live.error ?? new Error('공개 권한을 확인해 주세요.');
                setPublished(ids => [...new Set([...ids, input.id])]);
            }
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
    const liveIds = useMemo(() => new Set(published), [published]);
    const isPublished = draft && liveIds.has(draft.id);
    const query = filter.trim().toLocaleLowerCase('ko');
    const visibleDrafts = useMemo(() => drafts.filter(item => {
        const live = liveIds.has(item.id);
        return (!category || item.category === category)
            && (publication === 'all' || live === (publication === 'published'))
            && [item.name, item.local_name, item.aliases, item.address].some(value => value.toLocaleLowerCase('ko').includes(query));
    }), [drafts, liveIds, category, publication, query]);
    const publishedCount = drafts.filter(item => liveIds.has(item.id)).length;
    const filtered = Boolean(query || category || publication !== 'all');

    function selectDraft(id: string) {
        if (id !== selection && dirty && !window.confirm('저장하지 않은 변경사항을 버릴까요?')) return;
        if (id !== selection) setDirty(false);
        setSelection(id);
        setPreview(undefined);
        setNotice('');
        setMobileEditor(true);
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
                        onClick={() => { setPublication(value); setMobileEditor(false); }}>
                        <span className="block text-xs text-muted">{label}</span>
                        <span className="mt-1 block text-lg font-semibold tabular-nums sm:text-2xl">{loading ? '–' : count}</span>
                    </button>
                ))}
            </div>

            {feedback && !mobileEditor && <div className="mb-4">{feedback}</div>}

            <div className="grid items-start gap-4 lg:grid-cols-[minmax(20rem,2fr)_minmax(0,3fr)]">
                <section aria-label="관리할 장소 목록" className={`min-w-0 rounded-xl border border-line bg-paper lg:sticky lg:top-4 ${mobileEditor ? 'hidden lg:block' : ''}`}>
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
                                <button type="button" className="btn btn-primary min-h-10 shrink-0 px-3" disabled={busy || loading} onClick={() => selectDraft('')}>
                                    <Plus className="size-4" aria-hidden="true" />새 장소
                                </button>
                            </div>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(7rem,0.5fr)]">
                            <label className="relative">
                                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted" aria-hidden="true" />
                                <input type="search" aria-label="장소 검색" placeholder="이름·현지어·주소 검색"
                                    className={field + ' pl-8'} value={filter} onChange={event => setFilter(event.target.value)} />
                            </label>
                            <select className={field} aria-label="목록 카테고리" value={category} onChange={event => setCategory(event.target.value)}>
                                <option value="">전체 카테고리</option>
                                {Object.entries(STOP_ICON_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </div>
                    </header>

                    {!loading && <CatalogAdminMap places={visibleDrafts} selectedId={selection} onSelect={id => { if (!busy) selectDraft(id); }} />}
                    {loading ? <LoadingSkeleton label="관리자 장소 목록 불러오는 중" count={6} className="p-2" /> : (
                        <ul className="max-h-[65dvh] divide-y divide-line overflow-y-auto lg:max-h-[max(12rem,calc(100dvh-32rem))]">
                            {visibleDrafts.map(item => <li key={item.id}>
                                <button type="button" aria-pressed={selection === item.id} disabled={busy}
                                    className={`flex w-full items-center gap-3 border-l-2 px-3 py-3 text-left hover:bg-bg ${selection === item.id ? 'border-green bg-light' : 'border-transparent'}`}
                                    onClick={() => selectDraft(item.id)}>
                                    <PlaceCategoryIcon category={item.category} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-semibold">{item.name}</span>
                                        <span className="block truncate text-xs text-muted">{STOP_ICON_LABELS[item.category]}{item.local_name && ' · ' + item.local_name}</span>
                                    </span>
                                    <PublicationStatus published={liveIds.has(item.id)} />
                                </button>
                            </li>)}
                        </ul>
                    )}
                    {!loading && !visibleDrafts.length && <div className="grid justify-items-start gap-2 p-4 text-sm text-muted">
                        <p>{filtered ? '조건에 맞는 장소가 없습니다.' : '등록된 장소가 없습니다.'}</p>
                        {filtered && <button type="button" className="btn btn-outline btn-mini" onClick={() => { setFilter(''); setCategory(''); setPublication('all'); }}>필터 초기화</button>}
                    </div>}
                </section>

                <section aria-label="장소 편집" className={`min-w-0 rounded-xl border border-line bg-paper ${mobileEditor ? '' : 'hidden lg:block'}`}>
                    {loading ? <LoadingSkeleton label="장소 편집 화면 불러오는 중" shape="form" count={4} className="p-4" /> : (
                        <form key={selection} onChange={() => setDirty(true)} onSubmit={submit}>
                            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4 sm:p-5">
                                <div className="min-w-0">
                                    <button type="button" className="btn btn-text mb-2 lg:hidden" onClick={() => setMobileEditor(false)}>← 장소 목록</button>
                                    <h2 className="break-words text-lg font-semibold">{draft ? draft.name : '새 장소'}</h2>
                                </div>
                                <span className="flex items-center gap-2">
                                    {dirty && <span className="text-xs text-muted">저장하지 않은 변경사항</span>}
                                    {draft && <PublicationStatus published={Boolean(isPublished)} />}
                                </span>
                            </header>
                            <fieldset disabled={busy} className="grid gap-6 p-4 sm:p-5">
                                <section aria-label="기본 정보" className="grid gap-3">
                                    <h3 className="text-sm font-semibold">기본 정보</h3>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        {textFields.slice(0, 3).map(([name, label, length]) => (
                                            <label key={name} className={`${labelClass} ${name === 'aliases' ? 'sm:col-span-2' : ''}`}>{label}
                                                <input className={field} name={name} defaultValue={place[name]} maxLength={length} required={name === 'name'} />
                                            </label>
                                        ))}
                                        <label className={labelClass}>카테고리
                                            <select className={field} name="category" defaultValue={place.category}>
                                                {Object.entries(STOP_ICON_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                            </select>
                                        </label>
                                    </div>
                                </section>
                                <section aria-label="위치와 안내" className="grid gap-3 border-t border-line pt-5">
                                    <h3 className="text-sm font-semibold">위치와 안내</h3>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        {textFields.slice(3).map(([name, label, length]) => (
                                            <label key={name} className={labelClass}>{label}
                                                <input className={field} name={name} defaultValue={place[name]} maxLength={length} type={name === 'website' ? 'url' : 'text'} />
                                            </label>
                                        ))}
                                        <label className={labelClass}>위도<input className={field} name="lat" type="number" step="any" min={-90} max={90} defaultValue={place.lat ?? ''} /></label>
                                        <label className={labelClass}>경도<input className={field} name="lng" type="number" step="any" min={-180} max={180} defaultValue={place.lng ?? ''} /></label>
                                    </div>
                                    {([['description', '공개 소개', 3000], ['hours', '영업시간', 1000]] as const).map(([name, label, length]) => (
                                        <label key={name} className={labelClass}>{label}
                                            <textarea className={field} name={name} defaultValue={place[name]} maxLength={length} rows={2} />
                                        </label>
                                    ))}
                                </section>
                                <section aria-label="관리자 정보" className="border-t border-line pt-5">
                                    <label className={labelClass}>관리자 메모 <span className="text-xs font-normal text-muted">사용자 화면에 표시되지 않습니다.</span>
                                        <textarea className={field} name="review_note" defaultValue={place.review_note} maxLength={3000} rows={2} />
                                    </label>
                                </section>
                            </fieldset>
                            <footer className="sticky bottom-0 flex flex-wrap gap-2 rounded-b-xl border-t border-line bg-paper p-3 sm:p-4">
                                {feedback && mobileEditor && <div className="w-full">{feedback}</div>}
                                <button className="btn btn-outline" value="draft" disabled={busy}>초안 저장</button>
                                <button className="btn btn-outline" value="preview" disabled={busy}>미리보기</button>
                                <button className="btn btn-primary" value="publish" disabled={busy}>{isPublished ? '변경사항 공개' : '공개'}</button>
                                {isPublished && <button className="btn btn-outline sm:ml-auto" value="archive" formNoValidate disabled={busy}>공개 중단</button>}
                            </footer>
                        </form>
                    )}
                </section>
            </div>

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

