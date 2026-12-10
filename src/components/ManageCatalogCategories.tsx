import { useRef, useState, type FormEvent } from 'react';
import { Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { deleteCatalogCategory, saveCatalogCategory } from '../lib/catalogCategoryApi';
import { reloadCatalogCategories, useCatalogCategories } from '../hooks/useCatalogCategories';
import { useConfirm } from '../hooks/useConfirm';
import { useCatalogManagementScreen } from '../hooks/useCatalogManagementScreen';
import { errorMessage } from '../lib/errors';
import { STOP_ICON_LABELS, type StopIcon } from '../lib/stopIcons';
import { Modal, ModalHead } from './Modal';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';
import { CatalogManagementForm } from './CatalogManagementForm';
import { PlaceIconPicker } from './PlaceIconPicker';
import { CatalogIdentifierField } from './CatalogIdentifierField';
import { isCatalogIdentifier } from '../lib/catalogIdentifiers';

export function ManageCatalogCategories({ onClose }: { onClose: () => void }) {
    const categories = useCatalogCategories();
    const confirm = useConfirm();
    const nameField = useRef<HTMLInputElement>(null);
    const { editorId: id, openEditor, closeEditor } = useCatalogManagementScreen(nameField);
    const [label, setLabel] = useState('');
    const [clientId, setClientId] = useState('');
    const [icon, setIcon] = useState<StopIcon>('sightseeing');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [feedback, setFeedback] = useState('');
    const close = () => {
        if (busy) return;
        if (id === null) onClose();
        else reset();
    };

    function reset() {
        closeEditor();
        setLabel('');
        setClientId('');
        setIcon('sightseeing');
        setError('');
    }

    async function change(action: () => Promise<void>, success: string) {
        setBusy(true);
        setError('');
        setFeedback('');
        try {
            await action();
            await reloadCatalogCategories();
            reset();
            setFeedback(success);
        } catch (problem) {
            const code = typeof problem === 'object' && problem && 'code' in problem ? problem.code : '';
            const detail = typeof problem === 'object' && problem && 'message' in problem ? problem.message : '';
            setError(detail === 'catalog_category_used_by_trips' ? '여행 일정 또는 후보에서 사용 중인 카테고리입니다.'
                : code === '23503' ? '연결된 장소가 있습니다. 장소의 카테고리를 변경한 뒤 삭제해 주세요.'
                : code === '23505' ? '이미 사용 중인 이름이거나, 사용 이력이 있는 ID입니다.'
                : detail === 'catalog_category_missing' ? '이미 삭제됐거나 존재하지 않는 카테고리입니다.'
                : code === 'PGRST205' || code === 'PGRST202' ? '카테고리 관리 DB 마이그레이션을 먼저 적용해 주세요.'
                : errorMessage(problem, '카테고리를 변경하지 못했습니다.'));
        } finally { setBusy(false); }
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || id === null || !label.trim() || (!id && !isCatalogIdentifier(clientId.trim()))) return;
        void change(() => saveCatalogCategory(label.trim(), icon, clientId.trim(), id || undefined), id ? '카테고리를 수정했습니다.' : '카테고리를 등록했습니다.');
    }

    async function remove(key: string, name: string) {
        if (busy || !await confirm({ title: '카테고리를 삭제할까요?',
            message: `‘${name}’ 카테고리를 목록에서 숨깁니다. 기존 ID는 보관되며, 연결된 장소가 있으면 삭제할 수 없습니다.`, confirmLabel: '삭제', danger: true })) return;
        await change(() => deleteCatalogCategory(key), '카테고리를 삭제했습니다.');
    }

    async function copy(key: string) {
        try {
            await navigator.clipboard.writeText(key);
            setError('');
            setFeedback('카테고리 ID를 복사했습니다.');
        } catch {
            setError('ID를 복사하지 못했습니다. 목록의 ID를 직접 선택해 복사해 주세요.');
        }
    }

    const rowAction = 'icon-btn size-11 shrink-0 hover:bg-sunken';
    return <Modal open onClose={close} onCancel={close} labelledBy="catalog-category-heading">
        <div className="sticky top-0 z-10 bg-paper">
            <ModalHead id="catalog-category-heading" title={id === null ? '카테고리 관리' : id ? '카테고리 수정' : '새 카테고리 추가'}
                onClose={close} backTo={id === null ? undefined : '카테고리 목록으로 돌아가기'} />
        </div>
        {id !== null && <CatalogManagementForm busy={busy} error={error} valid={Boolean(label.trim() && (id || isCatalogIdentifier(clientId.trim())))}
            submitLabel={id ? '변경 저장' : '카테고리 추가'} onSubmit={submit} onCancel={close}>
            <label className="place-field-label">카테고리 이름
                <input ref={nameField} className="place-field min-h-11 scroll-mt-24" value={label} maxLength={80} required
                    onChange={event => setLabel(event.target.value)} />
            </label>
            <CatalogIdentifierField existingId={id} value={clientId} onChange={setClientId} placeholder="night-view" />
            <PlaceIconPicker legend="기본 아이콘" className="" value={icon} onChange={setIcon}
                hint={`선택한 아이콘 · ${STOP_ICON_LABELS[icon]}`} />
        </CatalogManagementForm>}
        <div hidden={id !== null}>
            <div className="grid gap-4 p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold">카테고리 목록 <span className="text-xs font-normal tabular-nums text-muted">{categories.length}개</span></h3>
                    <button type="button" className="btn btn-primary min-h-11" disabled={busy} onClick={event => {
                        reset(); setFeedback(''); openEditor('', event.currentTarget);
                    }}><Plus className="size-4" aria-hidden="true" />카테고리 추가</button>
                </div>
                {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                <p role="status" className={feedback ? 'text-sm text-primary-ink' : 'sr-only'}>{feedback}</p>
                <ul aria-label="카테고리 목록" className="grid gap-2.5">
                    {!categories.length && <li className="text-sm text-muted">등록된 카테고리가 없습니다.</li>}
                    {categories.map(item => <li key={item.key} className="grid min-w-0 gap-1 rounded-xl border border-line p-2.5">
                        <div className="flex min-w-0 items-center gap-2">
                            <PlaceCategoryIcon category={item.defaultIcon} />
                            <span className="min-w-0 flex-1 wrap-anywhere text-sm font-semibold">{item.label}</span>
                            <button type="button" className={rowAction} disabled={busy} aria-label={item.label + ' 수정'} onClick={event => {
                                openEditor(item.key, event.currentTarget);
                                setLabel(item.label); setIcon(item.defaultIcon); setError(''); setFeedback('');
                            }}><Pencil className="size-4" aria-hidden="true" /></button>
                            <button type="button" className={rowAction + ' hover:text-danger'} disabled={busy} aria-label={item.label + ' 삭제'}
                                onClick={() => void remove(item.key, item.label)}><Trash2 className="size-4" aria-hidden="true" /></button>
                        </div>
                        <div className="flex min-w-0 items-center gap-2 rounded-lg bg-bg pl-2.5 text-xs text-muted">
                            <span className="shrink-0 font-medium">ID</span>
                            <code className="min-w-0 flex-1 wrap-anywhere select-all">{item.key}</code>
                            <button type="button" className={rowAction} aria-label={item.label + ' ID 복사'} onClick={() => void copy(item.key)}>
                                <Copy className="size-4" aria-hidden="true" />
                            </button>
                        </div>
                    </li>)}
                </ul>
            </div>
        </div>
    </Modal>;
}
