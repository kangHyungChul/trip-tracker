import { useState, type FormEvent } from 'react';
import { ChevronRight, Copy, Pencil, Trash2 } from 'lucide-react';
import { useCatalogRegions } from '../hooks/useCatalogRegions';
import { useConfirm } from '../hooks/useConfirm';
import { errorMessage } from '../lib/errors';
import { deleteCatalogRegion, saveCatalogRegion } from '../lib/catalogRegionApi';
import { Modal, ModalFooter, ModalHead } from './Modal';

const messages: Record<string, string> = {
    '23505': '같은 단계에 이미 이 이름이 있습니다.',
    catalog_region_has_children: '소지역을 먼저 삭제해 주세요.',
    catalog_region_used_by_places: '연결된 장소가 있습니다. 장소의 지역을 변경한 뒤 삭제해 주세요.',
    catalog_region_used_by_trips: '여행의 기본 지역으로 사용 중입니다. 연결을 해제한 뒤 삭제해 주세요.',
    catalog_region_missing: '이 지역을 찾을 수 없습니다.',
    catalog_admin_required: '관리자만 지역을 삭제할 수 있습니다.',
};

export function ManageCatalogRegions({ onClose, backTo }: { onClose: () => void; backTo?: string }) {
    const { regions, reload } = useCatalogRegions();
    const confirm = useConfirm();
    const [parent, setParent] = useState('');
    const [editing, setEditing] = useState('');
    const [label, setLabel] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [feedback, setFeedback] = useState('');
    const selected = regions.find(region => region.key === parent);
    const scope = selected ? '소지역' : '대지역';
    const rows: { id: string; name: string; count?: number }[] = selected
        ? selected.areas.map(area => ({ id: selected.key + ':' + area.key, name: area.label }))
        : regions.map(region => ({ id: region.key, name: region.label, count: region.areas.length }));

    function resetForm() {
        setEditing('');
        setLabel('');
        setError('');
    }

    function openParent(id: string) {
        setParent(id);
        resetForm();
        setFeedback('');
    }

    async function change(operation: () => Promise<void>, success: string) {
        setBusy(true);
        setError('');
        setFeedback('');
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
        if (!name || busy) return;
        void change(() => saveCatalogRegion(name, selected?.key ?? null, editing || undefined), editing ? scope + ' 이름을 수정했습니다.' : scope + '을 등록했습니다.');
    }

    async function remove(id: string, name: string) {
        if (!await confirm({ title: '지역을 삭제할까요?', message: '‘' + name + '’ 지역을 삭제합니다.', confirmLabel: '삭제', danger: true })) return;
        await change(() => deleteCatalogRegion(id), scope + '을 삭제했습니다.');
    }

    async function copyId(id: string, name: string) {
        try {
            await navigator.clipboard.writeText(id);
            setError('');
            setFeedback(`‘${name}’ ID를 복사했습니다.`);
        } catch {
            setFeedback('');
            setError('ID를 자동으로 복사하지 못했습니다. 목록에서 ID 텍스트를 선택해 복사해 주세요.');
        }
    }

    const close = () => { if (!busy) onClose(); };

    return <Modal open onClose={close} onCancel={close} labelledBy="catalog-regions-title">
        <ModalHead id="catalog-regions-title" title="지역 관리" onClose={close} backTo={backTo} />
        <div className="grid gap-4 p-5">
            <div className="flex flex-wrap items-center gap-2">
                {selected && <button type="button" className="btn btn-outline" disabled={busy} onClick={() => openParent('')}>← 대지역 목록</button>}
                <h3 className="text-base font-semibold">{selected ? selected.label + ' 소지역' : '대지역 목록'}</h3>
            </div>
            {!selected && <p className="text-sm text-muted">대지역을 추가한 뒤 목록에서 선택하면 소지역을 관리할 수 있습니다.</p>}
            <ul className="max-h-64 divide-y divide-line overflow-auto rounded-lg border border-line px-3">
                {rows.length === 0 && <li className="py-3 text-sm text-muted">등록된 {scope}이 없습니다.</li>}
                {rows.map(row => <li key={row.id} className="grid py-1">
                    <div className="flex items-center gap-1">
                        {selected
                            ? <span className="min-w-0 flex-1 py-2 text-sm font-medium wrap-anywhere">{row.name}</span>
                            : <button type="button" disabled={busy} className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-left text-sm font-semibold" onClick={() => openParent(row.id)}>
                                <span className="min-w-0 wrap-anywhere">{row.name}</span>
                                {row.count !== undefined && <span className="shrink-0 text-xs text-muted">{row.count}개</span>}
                                <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
                            </button>}
                        <button type="button" className="grid size-10 shrink-0 place-items-center hover:text-primary-ink" disabled={busy} aria-label={row.name + ' 이름 수정'}
                            onClick={() => { resetForm(); setEditing(row.id); setLabel(row.name); setFeedback(''); }}><Pencil className="size-4" aria-hidden="true" /></button>
                        <button type="button" className="grid size-10 shrink-0 place-items-center text-danger" disabled={busy} aria-label={row.name + ' 삭제'}
                            onClick={() => void remove(row.id, row.name)}><Trash2 className="size-4" aria-hidden="true" /></button>
                    </div>
                    <div className="flex min-w-0 items-center gap-2 text-xs text-muted">
                        <span className="shrink-0 font-medium">{selected ? 'area_id' : 'region_id'}</span>
                        <code className="min-w-0 flex-1 wrap-anywhere select-all">{row.id}</code>
                        <button type="button" className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-bg hover:text-primary-ink"
                            disabled={busy} aria-label={`${row.name} ID 복사`} onClick={() => void copyId(row.id, row.name)}>
                            <Copy className="size-4" aria-hidden="true" />
                        </button>
                    </div>
                </li>)}
            </ul>
            <form onSubmit={submit} className="grid gap-2">
                <label className="place-field-label">{scope} 이름
                    <input className="place-field" required maxLength={80} disabled={busy} value={label} onChange={event => { setLabel(event.target.value); setFeedback(''); }} />
                </label>
                <div className="flex flex-wrap justify-end gap-2">
                    {editing && <button type="button" className="btn btn-outline" disabled={busy} onClick={resetForm}>수정 취소</button>}
                    <button type="submit" className="btn btn-primary" disabled={busy || !label.trim()}>{editing ? '이름 저장' : scope + ' 추가'}</button>
                </div>
            </form>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            {feedback && <p role="status" className="text-sm text-primary-ink">{feedback}</p>}
        </div>
        <ModalFooter><button type="button" className="btn btn-outline" disabled={busy} onClick={close}>닫기</button></ModalFooter>
    </Modal>;
}
