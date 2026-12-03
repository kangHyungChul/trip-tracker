import { useEffect, useState, type FormEvent } from 'react';
import { getMemberClient } from '../lib/memberAuth';
import type { PlaceDraft } from '../lib/placeCatalog';
import { STOP_ICON_LABELS } from '../lib/stopIcons';
import { errorMessage } from '../lib/errors';
import { catalogDraftsFromTrip } from '../lib/placeCatalog';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';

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

    const field = 'w-full rounded-lg border border-line px-3 py-2';
    const place = draft ?? blank;
    const keyword = filter.trim().toLowerCase();
    const visibleDrafts = drafts.filter(item => [item.name, item.local_name, STOP_ICON_LABELS[item.category]]
        .some(value => value.toLowerCase().includes(keyword)));
    function selectDraft(id: string) {
        setSelection(id);
        setPreview(undefined);
        setNotice('');
    }
    return (
        <section className="mt-6 grid gap-4 border-t border-line pt-6">
            {loading ? <p role="status">장소 목록 확인 중…</p> : (
                <>
                    <label className="grid gap-1 text-sm">여행 JSON에서 장소 가져오기
                        <input type="file" accept=".json,application/json" disabled={busy} onChange={event => {
                            const file = event.currentTarget.files?.[0];
                            event.currentTarget.value = '';
                            if (file) void importDrafts(file);
                        }} />
                    </label>
                    <div className="rounded-xl border border-line">
                        <div className="flex gap-2 border-b border-line p-3">
                            <input type="search" aria-label="관리할 장소 검색" placeholder="이름·현지어·카테고리 검색"
                                className={field} value={filter} onChange={event => setFilter(event.target.value)} />
                            <button type="button" className="btn btn-outline shrink-0" disabled={busy} onClick={() => selectDraft('')}>새 장소</button>
                        </div>
                        <ul className="max-h-60 divide-y divide-line overflow-auto">
                            {visibleDrafts.map(item => <li key={item.id}>
                                <button type="button" aria-pressed={selection === item.id}
                                    className={`flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-bg ${selection === item.id ? 'bg-light' : ''}`}
                                    disabled={busy} onClick={() => selectDraft(item.id)}>
                                    <PlaceCategoryIcon category={item.category} />
                                    <span className="min-w-0">
                                        <span className="block break-words font-semibold">{item.name}</span>
                                        <span className="text-sm text-muted">{STOP_ICON_LABELS[item.category]} · {published.includes(item.id) ? '공개' : '비공개'}</span>
                                    </span>
                                </button>
                            </li>)}
                        </ul>
                        {!visibleDrafts.length && <p className="p-3 text-sm text-muted">조건에 맞는 장소가 없습니다.</p>}
                    </div>
                    <form key={selection} className="grid gap-4" onSubmit={submit}>
                        {textFields.map(([name, label, length]) => (
                            <label key={name} className="grid gap-1">{label}
                                <input className={field} name={name} defaultValue={place[name]} maxLength={length} required={name === 'name'} type={name === 'website' ? 'url' : 'text'} />
                            </label>
                        ))}
                        <label className="grid gap-1">카테고리
                            <select className={field} name="category" defaultValue={place.category}>
                                {Object.entries(STOP_ICON_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </label>
                        <div className="grid grid-cols-2 gap-3">
                            <label>위도<input className={field} name="lat" type="number" step="any" min={-90} max={90} defaultValue={place.lat ?? ''} /></label>
                            <label>경도<input className={field} name="lng" type="number" step="any" min={-180} max={180} defaultValue={place.lng ?? ''} /></label>
                        </div>
                        {([['description', '공개 소개', 3000], ['hours', '영업시간', 1000], ['review_note', '관리자 메모', 3000]] as const).map(([name, label, length]) => (
                            <label key={name} className="grid gap-1">{label}
                                <textarea className={field} name={name} defaultValue={place[name]} maxLength={length} rows={2} />
                            </label>
                        ))}
                        <div className="flex flex-wrap gap-2">
                            <button className="btn btn-outline" value="preview" disabled={busy}>미리보기</button>
                            <button className="btn btn-outline" value="draft" disabled={busy}>초안 저장</button>
                            <button className="btn btn-primary" value="publish" disabled={busy}>공개</button>
                            {draft && published.includes(draft.id) &&
                                <button className="btn btn-outline" value="archive" disabled={busy}>공개 중단</button>}
                        </div>
                    </form>
                </>
            )}
            {preview && <aside aria-label="공개 미리보기" className="grid gap-2 rounded-xl border border-line p-4">
                <p className="text-sm text-muted">공개 미리보기</p>
                <h2 className="font-semibold">{preview.name}</h2>
                {[preview.local_name, preview.address, preview.description, preview.hours].filter(Boolean).map((value, index) => <p key={index}>{value}</p>)}
            </aside>}
            {notice && <p role={error ? 'alert' : 'status'}>{notice}</p>}
        </section>
    );
}

