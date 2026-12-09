import { useEffect, useRef, useState } from 'react';
import { ChevronDown, FileJson, Upload } from 'lucide-react';
import { applyCatalogImport } from '../lib/catalogAdmin';
import { formatCatalogFieldValue, catalogImportChanges, catalogImportHasValue, catalogImportValues, planCatalogImport, type CatalogImportEntry } from '../lib/catalogDataImport';
import { errorMessage } from '../lib/errors';
import { dismissCatalogFailure, recordCatalogFailure } from '../lib/catalogWorkspace';
import type { PlaceDraft } from '../lib/placeCatalog';
import { prepareCatalogPlaceMedia, type CatalogPlaceMedia } from '../lib/catalogImages';
import { placeCategoryLabel } from '../lib/placeCategories';
import type { Region } from '../lib/catalogRegions';
import { CatalogImportPreview } from './CatalogImportPreview';
import { CatalogRegionFilters } from './CatalogRegionFilters';
import { CatalogPlaceEditor } from './CatalogPlaceEditor';
import { Modal, ModalFooter, ModalHead } from './Modal';

type Choice = { target: string; fields: string[]; create: boolean };
type Row = { id: string; entry: CatalogImportEntry; choice: Choice; media?: CatalogPlaceMedia };
type Operation = { index: number; id: string; before: Record<string, unknown> | null; patch: Record<string, unknown>; media?: CatalogPlaceMedia };
const MAX_FILE_BYTES = 10_000_000;
const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function importDraft(place: CatalogImportEntry['place'], id: string): PlaceDraft {
    return { local_name: '', aliases: '', address: '', hours: '', website: '', description: '', review_note: '',
        lat: null, lng: null, ...place, id };
}

export function CatalogImportDialog({ drafts, regions, onChange, onClose, backTo }: {
    drafts: readonly PlaceDraft[];
    regions: readonly Region[];
    onChange: () => Promise<void>;
    onClose: () => void;
    backTo?: string;
}) {
    const [rows, setRows] = useState<Row[]>([]);
    const [fileName, setFileName] = useState('');
    const [expanded, setExpanded] = useState<ReadonlySet<number>>(() => new Set());
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [editing, setEditing] = useState<number>();
    const [editorError, setEditorError] = useState('');
    const photoUrls = useRef(new Map<File, string>());
    const stagedUploads = useRef(new Map<string, WeakMap<File, string>>());
    useEffect(() => {
        const urls = photoUrls.current;
        return () => { for (const url of urls.values()) URL.revokeObjectURL(url); urls.clear(); };
    }, []);
    const [results, setResults] = useState<Record<number, { ok: boolean; message: string }>>({});
    const close = () => { if (!busy) onClose(); };
    const editingRow = editing === undefined ? undefined : rows[editing];

    async function read(file: File) {
        setFileName(file.name);
        for (const url of photoUrls.current.values()) URL.revokeObjectURL(url);
        photoUrls.current.clear();
        stagedUploads.current.clear();
        setBusy(true);
        setRows([]);
        setExpanded(new Set());
        setResults({});
        setError('');
        try {
            if (file.size > MAX_FILE_BYTES) throw new Error('10MB 이하의 JSON을 선택해 주세요.');
            const entries = planCatalogImport(JSON.parse(await file.text()), drafts, regions);
            setRows(entries.map(entry => ({
                id: entry.place.id && idPattern.test(entry.place.id) ? entry.place.id : crypto.randomUUID(), entry,
                choice: { target: entry.matches.length === 1 ? entry.matches[0].id : '', fields: [], create: false },
            })));
            if (!entries.length) setError('가져올 장소가 없습니다.');
        } catch (problem) {
            setError(errorMessage(problem, 'JSON 파일을 읽지 못했습니다.'));
        } finally { setBusy(false); }
    }

    function choose(index: number, choice: Choice) {
        setRows(previous => previous.map((row, i) => i === index ? { ...row, choice } : row));
    }

    function stage(index: number, place: PlaceDraft, media: CatalogPlaceMedia) {
        const photos = media.photos.map(image => {
            if ('path' in image) return image;
            const preview = photoUrls.current.get(image.file) ?? URL.createObjectURL(image.file);
            photoUrls.current.set(image.file, preview);
            return { file: image.file, preview };
        });
        setRows(previous => previous.map((row, i) => i === index ? {
            ...row, media: { ...media, photos }, entry: { ...row.entry, place, regionNote: undefined },
        } : row));
        setResults(previous => {
            if (!previous[index]) return previous;
            const next = { ...previous };
            delete next[index];
            return next;
        });
        setEditing(undefined);
    }

    const operations = rows.flatMap<Operation>(({ entry, choice, id, media }, index) => {
        if (results[index]?.ok) return [];
        const target = entry.matches.find(match => match.id === choice.target);
        if (!target) return choice.create ? [{ index, id, before: null, patch: catalogImportValues(entry.place, catalogImportChanges(entry.place)), media }] : [];
        if (target.trashed_at) return [];
        const fields = catalogImportChanges(entry.place, target).filter(field => choice.fields.includes(field.label));
        if (!fields.length) return [];
        return [{ index, id: target.id, before: catalogImportValues(target, fields), patch: catalogImportValues(entry.place, fields) }];
    });

    async function apply() {
        if (busy || !operations.length) return;
        if (new Set(operations.map(operation => operation.id)).size !== operations.length) {
            setError('같은 대상 장소를 여러 행에서 선택했습니다. 한 행만 남겨 주세요.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            const batch = crypto.randomUUID();
            let applied = 0;
            for (const operation of operations) {
                let result;
                try {
                    let patch = operation.patch;
                    if (operation.media) {
                        const uploads = stagedUploads.current.get(operation.id) ?? new WeakMap<File, string>();
                        stagedUploads.current.set(operation.id, uploads);
                        const place = await prepareCatalogPlaceMedia(importDraft(rows[operation.index].entry.place, operation.id), operation.media, uploads);
                        patch = catalogImportValues(place, catalogImportChanges(place));
                    }
                    await applyCatalogImport(batch, operation.id, patch, operation.before);
                    applied += 1;
                    result = { ok: true, message: '적용 완료' };
                    await dismissCatalogFailure(operation.id).catch(() => undefined);
                } catch (problem) {
                    result = { ok: false, message: errorMessage(problem, '이 장소를 적용하지 못했습니다.') };
                    await recordCatalogFailure(operation.id, result.message).catch(() => undefined);
                }
                setResults(previous => ({ ...previous, [operation.index]: result }));
            }
            if (applied) await onChange();
        } catch (problem) {
            setError(errorMessage(problem, '장소 목록을 새로고침해 반영 결과를 확인해 주세요.'));
        } finally { setBusy(false); }
    }

    return <><Modal open size="wide" onClose={close} onCancel={close} labelledBy="catalog-import-title">
        <ModalHead id="catalog-import-title" title="JSON 가져오기 및 변경 검토" onClose={close} backTo={backTo} />
        <div className="grid gap-3 p-4">
            <p className="text-sm text-muted">여행 v3 JSON과 관리자 장소 백업을 지원합니다. 적용할 장소와 항목을 선택하세요. 신규 장소는 비공개 초안으로 등록됩니다.</p>
            <label className="relative flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-line bg-bg p-3 focus-within:ring-2 focus-within:ring-primary sm:p-4">
                <input aria-label="JSON 파일" className="peer absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
                    type="file" accept=".json,application/json" disabled={busy} onChange={event => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = '';
                    if (file) void read(file);
                }} />
                <FileJson className="size-5 shrink-0 text-primary-ink" aria-hidden="true" />
                <span className="min-w-0 flex-1 wrap-anywhere text-sm">
                    <strong className="block font-semibold">{fileName || 'JSON 파일'}</strong>
                    {!fileName && <span className="text-xs text-muted">최대 10MB</span>}
                </span>
                <span aria-hidden="true" className="btn btn-outline min-h-10 shrink-0 peer-disabled:opacity-50">
                    <Upload className="size-4" />{busy ? '처리 중…' : fileName ? '파일 바꾸기' : '파일 선택'}
                </span>
            </label>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            {rows.map(({ id, entry, choice, media }, index) => {
                const target = entry.matches.find(match => match.id === choice.target);
                const disabled = busy || results[index]?.ok;
                return <div key={index} className={`grid min-w-0 items-start rounded-xl border p-3 ${entry.matches.length
                    ? 'grid-cols-1' : 'grid-cols-[auto_minmax(0,1fr)] gap-x-2'} ${choice.create ? 'border-primary/40 bg-primary-soft/40' : 'border-line'}`}>
                    {!entry.matches.length && <label className="grid size-11 -m-1 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-bg" title="새 초안으로 등록">
                        <input type="checkbox" checked={choice.create} disabled={disabled}
                            aria-label={`${entry.place.name} 새 초안으로 등록`}
                            onChange={event => choose(index, { ...choice, create: event.target.checked })} />
                    </label>}
                    <details className="group min-w-0" onToggle={event => {
                    if (entry.matches.length) return;
                    const open = event.currentTarget.open;
                    setExpanded(previous => {
                        if (previous.has(index) === open) return previous;
                        const next = new Set(previous);
                        if (open) next.add(index);
                        else next.delete(index);
                        return next;
                    });
                }}>
                    <summary className="flex min-w-0 cursor-pointer list-none items-start justify-between gap-2 rounded-md [&::-webkit-details-marker]:hidden">
                        <span className="min-w-0 wrap-anywhere font-semibold">{entry.place.name}
                        <span className="ml-2 text-sm font-normal text-muted">{results[index]?.message ?? (entry.matches.length ? `일치 가능 ${entry.matches.length}곳` : '신규 장소')}</span>
                        {!entry.matches.length && <span className="mt-1 block text-sm font-normal text-muted">
                            {[placeCategoryLabel(entry.place.category), entry.place.local_name, entry.place.address].filter(Boolean).join(' · ')}
                        </span>}
                        </span>
                        <ChevronDown className="mt-0.5 size-4 shrink-0 text-muted group-open:rotate-180" aria-hidden="true" />
                    </summary>
                    <fieldset className="mt-3 grid gap-2" disabled={disabled}>
                        {entry.matches.length ? <label className="grid gap-1 text-sm">반영할 기존 장소
                            <select value={choice.target} onChange={event => choose(index, { target: event.target.value, fields: [], create: false })}>
                                <option value="">선택 안 함</option>
                                {entry.matches.map(match => <option key={match.id} value={match.id}>
                                    {[match.name, match.local_name, match.address || (match.lat != null ? `${match.lat}, ${match.lng}` : ''), match.trashed_at ? '휴지통' : ''].filter(Boolean).join(' · ')}
                                </option>)}
                            </select>
                        </label> : null}
                        {entry.regionNote && <p className="text-sm text-muted">{entry.regionNote}</p>}
                        {!entry.matches.length && expanded.has(index) && <div className="grid gap-1.5">
                            <span className="text-sm font-semibold">등록할 지역</span>
                            <CatalogRegionFilters assignment optional emptyRegionLabel="미분류 지역"
                                value={{ region: entry.place.region_id ?? '', area: entry.place.area_id?.split(':')[1] ?? '' }}
                                onChange={({ region, area }) => setRows(previous => previous.map((row, i) => i === index ? {
                                    ...row, entry: { ...row.entry, regionNote: undefined, place: { ...row.entry.place,
                                        region_id: region || null, area_id: region && area ? region + ':' + area : null } },
                                } : row))} />
                        </div>}
                        {target?.trashed_at && <p className="text-sm text-muted">휴지통에서 먼저 복구해야 적용할 수 있습니다.</p>}
                        {target && !target.trashed_at && catalogImportChanges(entry.place, target).map(field => <label key={field.label} className="flex items-start gap-2 border-t border-line py-2 text-sm">
                            <input type="checkbox" checked={choice.fields.includes(field.label)} onChange={event => choose(index, {
                                ...choice, fields: event.target.checked ? [...choice.fields, field.label] : choice.fields.filter(label => label !== field.label),
                            })} />
                            <span className="min-w-0 break-words"><strong>{field.label}</strong>{!catalogImportHasValue(entry.place, field) && ' · 기존 값 지우기'}
                                <span className="block text-muted">현재 {field.keys.map(key => formatCatalogFieldValue(target[key])).join(' / ')}</span>
                                <span className="block">변경 {field.keys.map(key => formatCatalogFieldValue(entry.place[key] ?? (entry.place[key] === undefined ? target[key] : null))).join(' / ')}</span>
                            </span>
                        </label>)}
                    </fieldset>
                    {!entry.matches.length && expanded.has(index) && <div className="mt-3 grid gap-2">
                        <div className="flex flex-wrap items-center justify-end gap-2">
                            {media && !results[index]?.ok && <span className="text-xs text-muted">편집한 내용 반영됨</span>}
                            <button type="button" className="btn btn-outline min-h-11" disabled={disabled} onClick={() => {
                                setEditorError('');
                                setEditing(index);
                            }}>초안 편집</button>
                        </div>
                        <CatalogImportPreview id={id} place={entry.place} regions={regions} images={media?.photos} />
                    </div>}
                    </details>
                </div>;
            })}
        </div>
        <ModalFooter>
            <button type="button" className="btn btn-outline" disabled={busy} onClick={close}>닫기</button>
            <button type="button" className="btn btn-primary" disabled={busy || !operations.length} onClick={() => void apply()}>
                {busy ? '처리 중…' : `${operations.length}곳 선택 적용`}
            </button>
        </ModalFooter>
    </Modal>
    {editingRow && editing !== undefined && <CatalogPlaceEditor key={editing} editorId={editingRow.id}
        draft={importDraft(editingRow.entry.place, editingRow.id)} busy={false}
        feedback={editorError && <p role="alert" className="text-sm text-danger">{editorError}</p>}
        onNotice={setEditorError} onClose={() => setEditing(undefined)}
        importReview={{ media: editingRow.media, onStage: (place, media) => stage(editing, place, media) }} />}
    </>;
}
