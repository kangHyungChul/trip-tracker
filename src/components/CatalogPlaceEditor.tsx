// 관리자 장소 편집 창: 입력·변경 감지·초기화·미리보기와 저장/공개/공개 중단/삭제 버튼

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Modal, ModalHead } from './Modal';
import { Disclosure } from './common';
import { CatalogPlaceDetail } from './CatalogPlaceDetail';
import { CatalogPlaceFields } from './CatalogPlaceFields';
import { PublicationStatus } from './CatalogAdminList';
import { useConfirm } from '../hooks/useConfirm';
import { readCatalogPlaceForm } from '../lib/catalogPlaceForm';
import { errorMessage } from '../lib/errors';
import type { CatalogPublication } from '../lib/catalogPublication';
import type { LatLng } from '../lib/coordinates';
import type { CatalogPlace, PlaceDraft } from '../lib/placeCatalog';
import { MAX_CATALOG_IMAGES, uploadCatalogImage, validateCatalogImages, type CatalogImage } from '../lib/catalogImages';
import { CatalogImageGallery } from './CatalogImageGallery';

const blank = { name: '', local_name: '', aliases: '', category: 'sightseeing', lat: null, lng: null,
    address: '', description: '', hours: '', website: '', review_note: '' } satisfies Omit<PlaceDraft, 'id'>;

const publicationHelp = {
    draft: '초안이 저장되어 있습니다. 공개하면 사용자 화면에 표시됩니다.',
    published: '저장된 내용이 사용자 화면에 반영되어 있습니다.',
    pending: '사용자 화면에는 이전 내용이 표시됩니다. 저장한 변경사항을 공개할 수 있습니다.',
};

const field = 'place-field min-w-0 text-sm text-ink';

interface Props {
    /** 편집할 장소 ID. '' 은 새 장소, null 은 닫힘 */
    editorId: string | null;
    draft?: PlaceDraft;
    status?: CatalogPublication;
    bias?: LatLng;
    busy: boolean;
    feedback: ReactNode;
    onNotice: (message: string) => void;
    onClose: () => void;
    /** 초안이 저장됐으면 true (공개 단계가 실패해도) */
    onSave: (input: PlaceDraft, publish: boolean) => Promise<boolean>;
    onDelete: () => void;
    onArchive: () => void;
}

export function CatalogPlaceEditor({ editorId, draft, status, bias, busy: saving, feedback, onNotice, onClose, onSave, onDelete, onArchive }: Props) {
    const confirm = useConfirm();
    const form = useRef<HTMLFormElement>(null);
    const [dirty, setDirty] = useState(false);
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
    const place = draft ?? blank;

    async function close() {
        if (preview) { setPreview(undefined); return; }
        if (busy || (dirty && !await confirm({ title: '저장하지 않은 변경사항을 버릴까요?', confirmLabel: '변경사항 버리기', danger: true }))) return;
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

    // 미리보기·초안 저장·공개는 입력 검사를 거쳐야 하므로 제출 버튼으로 두고, 어떤 버튼인지에 따라 나눕니다.
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const mode = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
        const data = new FormData(event.currentTarget);
        if (mode === 'preview') {
            try {
                setPreview(readCatalogPlaceForm(data, draft?.id ?? 'preview'));
                onNotice('');
            } catch (problem) {
                onNotice(errorMessage(problem, '미리보기를 열지 못했습니다.'));
            }
            return;
        }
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
            if (await onSave(input, mode === 'publish')) {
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
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-bg px-4 py-3 text-sm sm:px-5">
                    <p className="text-muted">{dirty ? '편집 중인 변경사항이 있습니다.' : status ? publicationHelp[status] : '초안으로 보관하거나 사용자 화면에 공개할 수 있습니다.'}</p>
                    <button type="button" className="btn btn-text" onClick={reset} disabled={busy || !dirty}>변경사항 초기화</button>
                </div>
                <div hidden={Boolean(preview)}>
                    <fieldset disabled={busy} className="grid gap-6 p-4 sm:p-5">
                        <CatalogPlaceFields place={place} bias={bias} onChange={() => setDirty(true)} />
                        <section aria-label="장소 이미지 관리" className="grid gap-3">
                            <h3 className="font-semibold">장소 이미지 <span className="text-sm text-muted">{images.length} / {MAX_CATALOG_IMAGES}</span></h3>
                            <CatalogImageGallery images={images} name={place.name || '새 장소'} />
                            <label className="place-field-label">이미지 추가
                                <input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={images.length >= MAX_CATALOG_IMAGES}
                                    onChange={event => {
                                        const files = Array.from(event.currentTarget.files ?? []);
                                        event.currentTarget.value = '';
                                        if (files.length) addImages(files);
                                    }} />
                            </label>
                            <p className="text-xs text-muted">JPEG, PNG, WebP · 한 장당 최대 5MB</p>
                            {images.length > 0 && <ol className="grid gap-1">
                                {images.map((image, index) => <li key={'path' in image ? image.path : image.preview} className="flex items-center gap-2 border-b border-line py-1">
                                    <span className="min-w-0 flex-1 truncate text-sm" title={'file' in image ? image.file.name : undefined}>
                                        사진 {index + 1}{index === 0 && ' · 대표'}{'file' in image && ' · ' + image.file.name}
                                    </span>
                                    {index > 0 && <button type="button" className="btn btn-text" onClick={() => {
                                        setImages(current => [image, ...current.filter(item => item !== image)]);
                                        setDirty(true);
                                    }}>대표로 지정</button>}
                                    <button type="button" className="btn btn-text text-danger" aria-label={`사진 ${index + 1} 삭제`} onClick={() => {
                                        if ('preview' in image) { URL.revokeObjectURL(image.preview); objectUrls.current.delete(image.preview); }
                                        setImages(current => current.filter(item => item !== image));
                                        setDirty(true);
                                    }}>삭제</button>
                                </li>)}
                            </ol>}
                        </section>
                        <Disclosure title="추가 정보">
                            <div className="mt-4 grid gap-3">
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {([['local_name', '현지어 이름', 250], ['aliases', '검색 별칭', 1000], ['website', '공식 링크', 2000]] as const).map(([name, label, maxLength]) => (
                                        <label key={name} className="place-field-label">{label}
                                            <input className={field} name={name} defaultValue={place[name]} maxLength={maxLength} type={name === 'website' ? 'url' : 'text'} />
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
                    </fieldset>
                </div>
                {preview && <section aria-label="공개 미리보기" className="grid gap-4 p-5">
                    <h3 className="font-semibold">{preview.name} · 공개 미리보기</h3>
                    <CatalogPlaceDetail place={preview} images={images} />
                </section>}
                <footer className="sticky bottom-0 z-10 flex flex-wrap justify-end gap-2 rounded-b-xl border-t border-line bg-paper p-3 sm:p-4 [&>button]:min-h-10">
                    {feedback && <div className="w-full">{feedback}</div>}
                    {preview ? <button type="button" className="btn btn-outline" onClick={() => setPreview(undefined)}>편집으로 돌아가기</button> : <>
                        <button className="btn btn-outline" value="draft" disabled={busy}>초안 저장</button>
                        <button className="btn btn-outline" value="preview" disabled={busy}>미리보기</button>
                        <button className="btn btn-primary" value="publish" disabled={busy}>{uploading ? '저장 중…' : published ? '변경사항 공개' : '공개하기'}</button>
                        {draft && <div className="mr-auto flex flex-wrap gap-1 sm:order-first">
                            <button type="button" className="btn btn-ghost text-danger hover:bg-danger-soft" disabled={busy} onClick={onDelete}>삭제</button>
                            {published && <button type="button" className="btn btn-ghost text-muted" disabled={busy} onClick={onArchive}>공개 중단</button>}
                        </div>}
                    </>}
                </footer>
            </form>
        </Modal>
    );
}
