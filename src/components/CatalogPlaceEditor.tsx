// 관리자 장소 편집 창: 입력·변경 감지·초기화·미리보기와 저장/공개/공개 중단/삭제 버튼

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Modal, ModalHead } from './Modal';
import { Disclosure, ExternalLink } from './common';
import { CatalogPlaceDetail } from './CatalogPlaceDetail';
import { CatalogPlaceFields } from './CatalogPlaceFields';
import { PublicationStatus } from './CatalogAdminList';
import { useConfirm } from '../hooks/useConfirm';
import { dirtyEditors } from '../hooks/useHashRoute';
import { readCatalogPlaceForm } from '../lib/catalogPlaceForm';
import { errorMessage } from '../lib/errors';
import type { CatalogPublication } from '../lib/catalogPublication';
import type { LatLng } from '../lib/coordinates';
import type { CatalogPlace, PlaceDraft } from '../lib/placeCatalog';
import { uploadCatalogImage, validateCatalogImages, type CatalogImage } from '../lib/catalogImages';
import { CatalogImageManager } from './CatalogImageGallery';
import { CatalogUsage } from './CatalogUsage';
import type { CatalogReport } from '../lib/catalogWorkspace';
import { safeURL } from '../lib/links';

const blank = { name: '', local_name: '', aliases: '', category: 'sightseeing', lat: null, lng: null,
    address: '', description: '', hours: '', website: '', google_maps_url: null, review_note: '' } satisfies Omit<PlaceDraft, 'id'>;

const TAB = '-mb-px min-h-10 border-b-2 border-transparent px-3 text-sm font-semibold text-muted hover:text-ink aria-selected:border-primary aria-selected:text-primary-ink';

const field = 'place-field min-w-0 text-sm text-ink';

interface Props {
    /** 편집할 장소 ID. '' 은 새 장소, null 은 닫힘 */
    editorId: string | null;
    draft?: PlaceDraft;
    proposal?: CatalogReport;
    status?: CatalogPublication;
    bias?: LatLng;
    busy: boolean;
    feedback: ReactNode;
    onNotice: (message: string) => void;
    onClose: () => void;
    /** 초안이 저장됐으면 true (공개 단계가 실패해도) */
    onSave: (input: PlaceDraft, publish: boolean, completeReport: boolean) => Promise<boolean>;
    onDelete: () => void;
    onArchive: () => void;
    onToggleClosure: () => void;
    onFinishProposal?: () => void;
}

export function CatalogPlaceEditor({ editorId, draft, proposal, status, bias, busy: saving, feedback, onNotice, onClose, onSave, onDelete, onArchive, onToggleClosure, onFinishProposal }: Props) {
    const confirm = useConfirm();
    const form = useRef<HTMLFormElement>(null);
    const [dirty, setDirty] = useState(false);
    const unsaved = useRef({});
    useEffect(() => {
        const token = unsaved.current;
        if (dirty && editorId !== null) dirtyEditors.add(token);
        return () => { dirtyEditors.delete(token); };
    }, [dirty, editorId]);
    const [revision, setRevision] = useState(0);
    const [preview, setPreview] = useState<CatalogPlace>();
    const [images, setImages] = useState<CatalogImage[]>(() => draft?.image_paths?.map(path => ({ path })) ?? []);
    const [uploading, setUploading] = useState(false);
    const objectUrls = useRef(new Set<string>());
    const staged = useRef<{ id: string; uploads: WeakMap<File, string> }>(null);
    const busy = saving || uploading;
    useEffect(() => {
        const urls = objectUrls.current;
        return () => { urls.forEach(url => URL.revokeObjectURL(url)); urls.clear(); };
    }, [editorId]);
    // 다른 장소를 열거나 창을 다시 열면 편집 상태를 처음부터 시작합니다.
    const [shownId, setShownId] = useState(editorId);
    if (shownId !== editorId) {
        setShownId(editorId);
        setDirty(false);
        setPreview(undefined);
        setImages(draft?.image_paths?.map(path => ({ path })) ?? []);
    }
    const place = draft ?? (proposal ? { ...blank, name: proposal.place_name, address: proposal.proposed_address ?? '',
        lat: proposal.proposed_lat ?? null, lng: proposal.proposed_lng ?? null } : blank);
    const proposedUrl = safeURL(proposal?.proposed_url ?? '');

    async function close() {
        if (preview) { setPreview(undefined); return; }
        if (busy || (dirty && dirtyEditors.has(unsaved.current) && !await confirm({ title: '저장하지 않은 변경사항을 버릴까요?', cancelLabel: '계속 편집', confirmLabel: '변경사항 버리기', danger: true }))) return;
        onClose();
    }

    async function reset() {
        if (!dirty || !await confirm({ title: '저장하지 않은 변경사항을 초기화할까요?', confirmLabel: '초기화', danger: true })) return;
        setRevision(version => version + 1);
        setImages(draft?.image_paths?.map(path => ({ path })) ?? []);
        objectUrls.current.forEach(url => URL.revokeObjectURL(url));
        objectUrls.current.clear();
        setDirty(false);
        onNotice('');
        requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>('input[name="name"]')?.focus());
    }

    /** 미리보기 탭: 입력 검사를 통과해야 공개 화면 모양으로 보여 줍니다. */
    function showPreview() {
        const element = form.current;
        if (!element || preview || !element.reportValidity()) return;
        try {
            setPreview(readCatalogPlaceForm(new FormData(element), draft?.id ?? 'preview'));
            onNotice('');
        } catch (problem) {
            onNotice(errorMessage(problem, '미리보기를 열지 못했습니다.'));
        }
    }

    // 초안 저장·공개는 입력 검사를 거쳐야 하므로 제출 버튼으로 두고, 어떤 버튼인지에 따라 나눕니다.
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const mode = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
        const data = new FormData(event.currentTarget);
        if (busy) return;
        if (!staged.current || (draft && staged.current.id !== draft.id)) {
            staged.current = { id: draft?.id ?? crypto.randomUUID(), uploads: new WeakMap() };
        }
        const { id, uploads } = staged.current;
        setUploading(true);
        try {
            const input = readCatalogPlaceForm(data, id);
            input.image_paths = [];
            for (const image of images) {
                if ('path' in image) {
                    input.image_paths.push(image.path);
                    continue;
                }
                const path = uploads.get(image.file) ?? await uploadCatalogImage(id, image.file);
                uploads.set(image.file, path);
                input.image_paths.push(path);
            }
            if (await onSave(input, mode === 'publish', data.has('complete_report'))) {
                setDirty(false);
                staged.current = null;
            }
        } catch (problem) {
            onNotice(errorMessage(problem, '이미지를 업로드하거나 장소를 저장하지 못했습니다.'));
        } finally {
            setUploading(false);
        }
    }

    function addImages(files: File[]) {
        try {
            validateCatalogImages(files, images.length);
            const additions = files.map(file => {
                const preview = URL.createObjectURL(file);
                objectUrls.current.add(preview);
                return { file, preview };
            });
            setImages(current => [...current, ...additions]);
            setDirty(true);
            onNotice('');
        } catch (problem) {
            onNotice(errorMessage(problem));
        }
    }

    const published = status !== undefined && status !== 'draft';
    return (
        <Modal open={editorId !== null} onClose={close} onCancel={close} labelledBy="catalog-editor-title">
            <form ref={form} key={`${editorId}:${revision}`} onChange={() => setDirty(true)} onSubmit={submit}>
                <ModalHead id="catalog-editor-title" title={draft?.name ?? '새 장소'} subtitle={status ? <PublicationStatus state={status} /> : '아직 저장되지 않은 장소'} onClose={close} />
                <div role="tablist" aria-label="편집 화면" className="flex gap-1 border-b border-line px-3 sm:px-4">
                    <button type="button" role="tab" aria-selected={!preview} className={TAB} onClick={() => setPreview(undefined)}>편집</button>
                    <button type="button" role="tab" aria-selected={Boolean(preview)} className={TAB} onClick={showPreview}>미리보기</button>
                </div>
                {/* 고친 내용이 있을 때만 안내와 되돌리기를 보여 줍니다. */}
                {dirty && !preview && <div role="status" className="flex items-center justify-between gap-2 border-b border-line bg-primary-soft px-4 py-2 text-sm text-primary-ink sm:px-5">
                    <p>저장하지 않은 변경사항이 있습니다.</p>
                    <button type="button" className="btn btn-text shrink-0" onClick={reset} disabled={busy}>되돌리기</button>
                </div>}
                <div hidden={Boolean(preview)}>
                    <fieldset disabled={busy} className="grid gap-6 p-4 sm:p-5">
                        {proposedUrl && <ExternalLink href={proposedUrl} className="text-sm text-primary-ink">제보 지도 링크 확인</ExternalLink>}
                        <CatalogPlaceFields place={place} bias={bias} onChange={() => setDirty(true)} />
                        <CatalogImageManager images={images} name={place.name || '새 장소'} disabled={busy} onAdd={addImages}
                            onReorder={next => {
                                setImages(next);
                                setDirty(true);
                            }}
                            onCover={image => {
                                setImages(current => [image, ...current.filter(item => item !== image)]);
                                setDirty(true);
                            }}
                            onRemove={image => {
                                if ('preview' in image) { URL.revokeObjectURL(image.preview); objectUrls.current.delete(image.preview); }
                                setImages(current => current.filter(item => item !== image));
                                setDirty(true);
                            }} />
                        <Disclosure title="추가 정보">
                            <div className="mt-4 grid gap-3">
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {([['local_name', '현지어 이름', 250], ['aliases', '검색 별칭', 1000], ['website', '공식 링크', 2000], ['google_maps_url', 'Google 지도 링크', 2000]] as const).map(([name, label, maxLength]) => (
                                        <label key={name} className="place-field-label">{label}
                                            <input className={field} name={name} defaultValue={place[name] ?? ''} maxLength={maxLength} type={name === 'website' || name === 'google_maps_url' ? 'url' : 'text'} />
                                        </label>
                                    ))}
                                </div>
                                {([['description', '공개 소개', 3000], ['hours', '영업시간', 1000], ['review_note', '관리자 메모 (비공개)', 3000]] as const).map(([name, label, maxLength]) => (
                                    <label key={name} className="place-field-label">{label}
                                        <textarea className={field} name={name} defaultValue={place[name]} maxLength={maxLength} rows={2} />
                                    </label>
                                ))}
                            </div>
                        </Disclosure>
                        {proposal && <label className="flex items-center gap-2 rounded-lg border border-line p-3 text-sm">
                            <input type="checkbox" name="complete_report" defaultChecked /> 저장 후 이 제보를 처리 완료로 표시
                        </label>}
                        {draft && <section aria-labelledby="catalog-manage-title" className="grid gap-2 border-t border-line pt-4">
                            <h3 id="catalog-manage-title" className="text-sm font-semibold">장소 관리</h3>
                            <CatalogUsage key={draft.id} id={draft.id} />
                            <Disclosure title="상태 변경">
                                <div className="mt-3 grid gap-3">
                                    {published && <div className="grid gap-1">
                                        <button type="button" className="btn btn-outline justify-self-start" onClick={onArchive}>공개 중단</button>
                                        <p className="text-xs text-muted">탐색과 공개 상세에서 숨깁니다. 초안과 기존 일정·북마크 연결은 보관됩니다.</p>
                                    </div>}
                                    <div className="grid gap-1">
                                        <button type="button" className="btn btn-outline justify-self-start" onClick={onToggleClosure}>{draft.closed_at ? '폐업 표시 해제' : '폐업으로 표시'}</button>
                                        <p className="text-xs text-muted">{draft.closed_at ? '공개 중인 장소는 탐색에 다시 표시됩니다.' : '탐색에서 숨기고 기존 일정과 북마크에 폐업으로 표시합니다.'}</p>
                                    </div>
                                    <div className="grid gap-1">
                                        <button type="button" className="btn btn-outline justify-self-start border-danger/30 text-danger hover:bg-danger-soft" onClick={onDelete}>휴지통으로 이동</button>
                                        <p className="text-xs text-muted">관리 목록과 탐색에서 제외합니다. 기존 연결은 유지되고 휴지통에서 복구할 수 있습니다.</p>
                                    </div>
                                </div>
                            </Disclosure>
                        </section>}
                    </fieldset>
                </div>
                {preview && <section aria-label="공개 미리보기" className="grid gap-4 p-5">
                    <h3 className="font-semibold">{preview.name} · 공개 미리보기</h3>
                    <CatalogPlaceDetail place={preview} images={images} />
                </section>}
                <footer className="sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 rounded-b-xl border-t border-line bg-paper p-3 sm:p-4">
                    {feedback && <div className="w-full">{feedback}</div>}
                    {onFinishProposal && <button type="button" className="btn btn-outline" disabled={busy} onClick={onFinishProposal}>제보 처리만 다시 시도</button>}
                    {/* 휴대폰: 두 버튼을 반씩 / 넓은 화면: 오른쪽 정렬 */}
                    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto [&>button]:min-h-10">
                        <button className="btn btn-outline" value="draft" disabled={busy}>초안 저장</button>
                        <button className="btn btn-primary" value="publish" disabled={busy}>{uploading ? '저장 중…' : published ? '변경사항 공개' : '공개하기'}</button>
                    </div>
                </footer>
            </form>
        </Modal>
    );
}
