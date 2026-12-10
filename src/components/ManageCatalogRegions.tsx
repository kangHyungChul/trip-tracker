import { useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, ChevronRight, Copy, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCatalogRegions } from '../hooks/useCatalogRegions';
import { useConfirm } from '../hooks/useConfirm';
import { useCatalogManagementScreen } from '../hooks/useCatalogManagementScreen';
import { errorMessage } from '../lib/errors';
import { deleteCatalogRegion, saveCatalogRegion } from '../lib/catalogRegionApi';
import { Modal, ModalHead } from './Modal';
import { CatalogManagementForm } from './CatalogManagementForm';
import { CatalogIdentifierField } from './CatalogIdentifierField';
import { isNewRegionIdentifier } from '../lib/catalogIdentifiers';

const messages: Record<string, string> = {
    '23505': '같은 단계에 이미 사용 중인 이름이거나, 사용 이력이 있는 ID입니다.',
    catalog_region_has_children: '소지역을 먼저 삭제해 주세요.',
    catalog_region_used_by_places: '연결된 장소가 있습니다. 장소의 지역을 변경한 뒤 삭제해 주세요.',
    catalog_region_used_by_trips: '여행의 기본 지역으로 사용 중입니다. 연결을 해제한 뒤 삭제해 주세요.',
    catalog_region_missing: '이 지역을 찾을 수 없습니다.',
    catalog_region_parent_archived: '먼저 대지역을 복구한 뒤 소지역을 등록해 주세요.',
    catalog_admin_required: '관리자만 지역을 삭제할 수 있습니다.',
};

export function ManageCatalogRegions({ onClose, backTo }: { onClose: () => void; backTo?: string }) {
    const { regions, reload } = useCatalogRegions();
    const confirm = useConfirm();
    const [parent, setParent] = useState('');
    const [label, setLabel] = useState('');
    const [clientId, setClientId] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [feedback, setFeedback] = useState('');
    const [copiedId, setCopiedId] = useState('');
    const nameInput = useRef<HTMLInputElement>(null);
    const { editorId: editing, openEditor, closeEditor } = useCatalogManagementScreen(nameInput);
    const selected = regions.find(region => region.key === parent);
    const scope = selected ? '소지역' : '대지역';
    const rows: { id: string; name: string; count?: number }[] = selected
        ? selected.areas.map(area => ({ id: selected.key + ':' + area.key, name: area.label }))
        : regions.map(region => ({ id: region.key, name: region.label, count: region.areas.length }));

    function resetForm() {
        closeEditor();
        setLabel('');
        setClientId('');
        setError('');
    }

    function openParent(id: string) {
        setParent(id);
        resetForm();
        setFeedback('');
        setCopiedId('');
    }

    async function change(operation: () => Promise<void>, success: string) {
        setBusy(true);
        setError('');
        setFeedback('');
        setCopiedId('');
        try {
            await operation();
            await reload();
            resetForm();
            setFeedback(success);
        } catch (problem) {
            const code = typeof problem === 'object' && problem && 'code' in problem ? String(problem.code) : '';
            const message = typeof problem === 'object' && problem && 'message' in problem && typeof problem.message === 'string'
                ? problem.message : errorMessage(problem, '지역 변경을 완료하지 못했습니다.');
            setError(messages[code] ?? messages[message] ?? message);
        } finally {
            setBusy(false);
        }
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const name = label.trim();
        if (!name || busy || editing === null || (!editing && !isNewRegionIdentifier(clientId.trim()))) return;
        void change(() => saveCatalogRegion(name, selected?.key ?? null, clientId.trim(), editing || undefined), editing ? scope + ' 이름을 수정했습니다.' : scope + '을 등록했습니다.');
    }

    async function remove(id: string, name: string) {
        if (!await confirm({ title: '지역을 삭제할까요?', message: `‘${name}’ 지역을 목록에서 숨깁니다. 기존 ID는 보관됩니다.`, confirmLabel: '삭제', danger: true })) return;
        await change(() => deleteCatalogRegion(id), scope + '을 삭제했습니다.');
    }

    async function copyId(id: string, name: string) {
        try {
            await navigator.clipboard.writeText(id);
            setError('');
            setCopiedId(id);
            setFeedback(`‘${name}’ ID를 복사했습니다.`);
        } catch {
            setFeedback('');
            setCopiedId('');
            setError('ID를 자동으로 복사하지 못했습니다. 목록에서 ID 텍스트를 선택해 복사해 주세요.');
        }
    }

    const close = () => {
        if (busy) return;
        if (editing === null) onClose();
        else resetForm();
    };
    const rowAction = 'grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink disabled:opacity-50';

    return <Modal open onClose={close} onCancel={close} labelledBy="catalog-regions-title">
        <div className="sticky top-0 z-10 bg-paper">
            <ModalHead id="catalog-regions-title" title={editing === null ? '지역 관리' : editing ? scope + ' 수정' : '새 ' + scope + ' 추가'}
                subtitle={editing !== null && selected ? selected.label : undefined}
                onClose={close} backTo={editing === null ? backTo : scope + ' 목록으로 돌아가기'} />
        </div>
        {editing !== null && <CatalogManagementForm busy={busy} error={error} valid={Boolean(label.trim() && (editing || isNewRegionIdentifier(clientId.trim())))}
            submitLabel={editing ? '이름 저장' : scope + ' 추가'} onSubmit={submit} onCancel={close}>
            <label className="place-field-label">{scope} 이름
                <input ref={nameInput} className="place-field min-h-11 scroll-mt-24" required maxLength={80}
                    value={label} onChange={event => setLabel(event.target.value)} />
            </label>
            <CatalogIdentifierField existingId={editing} value={clientId} onChange={setClientId} parentId={selected?.key}
                placeholder={selected ? 'odori' : 'sapporo'} reserveOther />
        </CatalogManagementForm>}
        <div hidden={editing !== null}>
            <div className="grid gap-4 px-4 py-4 sm:gap-5 sm:px-6">
                <div className="grid min-w-0 gap-1">
                    {selected && <button type="button" className="-ml-2 flex min-h-11 items-center gap-1.5 justify-self-start rounded-lg px-2 text-sm font-semibold text-primary-ink hover:bg-primary-soft"
                        disabled={busy} onClick={() => openParent('')}><ArrowLeft className="size-4" aria-hidden="true" />대지역 목록</button>}
                    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                        <h3 className="min-w-0 wrap-anywhere text-base font-bold">
                            {selected ? selected.label + ' 소지역' : '대지역 목록'} <span className="text-xs font-normal tabular-nums text-muted">{rows.length}개</span>
                        </h3>
                        <button type="button" className="btn btn-primary min-h-11 shrink-0" disabled={busy} onClick={event => {
                            resetForm(); setFeedback(''); setCopiedId(''); openEditor('', event.currentTarget);
                        }}><Plus className="size-4 shrink-0" aria-hidden="true" />{scope} 추가</button>
                    </div>
                </div>
                {error && <p role="alert" className="wrap-anywhere text-sm text-danger">{error}</p>}
                <p role="status" className={feedback ? 'text-sm text-primary-ink' : 'sr-only'}>{feedback}</p>
                <ul aria-label={scope + ' 목록'} className="grid gap-2.5">
                    {rows.length === 0 && <li className="flex items-center gap-2 py-5 text-sm text-muted">
                        <MapPin className="size-4 shrink-0" aria-hidden="true" />등록된 {scope}이 없습니다.
                    </li>}
                    {rows.map(row => <li key={row.id} className="grid min-w-0 gap-0.5 rounded-xl border border-line bg-paper p-2.5">
                        <div className="flex items-center gap-0.5">
                            {selected
                                ? <span className="min-w-0 flex-1 py-2 text-sm font-medium wrap-anywhere">{row.name}</span>
                                : <button type="button" disabled={busy} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg text-left text-sm font-semibold hover:text-primary-ink" onClick={() => openParent(row.id)}>
                                    <span className="min-w-0 wrap-anywhere">{row.name}</span>
                                    {row.count !== undefined && <span className="shrink-0 text-xs font-normal text-muted">소지역 {row.count}개</span>}
                                    <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
                                </button>}
                            <button type="button" className={rowAction} disabled={busy} aria-label={row.name + ' 이름 수정'}
                                onClick={event => {
                                    openEditor(row.id, event.currentTarget);
                                    setError(''); setLabel(row.name); setFeedback(''); setCopiedId('');
                                }}><Pencil className="size-4" aria-hidden="true" /></button>
                            <button type="button" className={`${rowAction} hover:text-danger`} disabled={busy} aria-label={row.name + ' 삭제'}
                                onClick={() => void remove(row.id, row.name)}><Trash2 className="size-4" aria-hidden="true" /></button>
                        </div>
                        <div className="flex min-w-0 items-center gap-2 rounded-lg bg-bg pl-2.5 text-xs text-muted">
                            <span className="shrink-0 font-medium">{selected ? 'area_id' : 'region_id'}</span>
                            <code className="min-w-0 flex-1 wrap-anywhere select-all">{row.id}</code>
                            <button type="button" className={rowAction}
                                disabled={busy} aria-label={`${row.name} ID 복사`} onClick={() => void copyId(row.id, row.name)}>
                                {copiedId === row.id ? <Check className="size-4 text-primary-ink" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                            </button>
                        </div>
                    </li>)}
                </ul>
            </div>
        </div>
    </Modal>;
}
