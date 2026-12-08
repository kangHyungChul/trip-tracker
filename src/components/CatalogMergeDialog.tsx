import { useState } from 'react';
import { useConfirm } from '../hooks/useConfirm';
import { readCatalogPlaceUsage } from '../lib/catalogAdmin';
import { catalogImportChanges, catalogImportHasValue, catalogImportValues } from '../lib/catalogDataImport';
import { mergeCatalogPlaces } from '../lib/catalogWorkspace';
import { errorMessage } from '../lib/errors';
import type { PlaceDraft } from '../lib/placeCatalog';
import { Modal, ModalFooter, ModalHead } from './Modal';

const show = (value: unknown) => value == null || value === '' ? '—' : typeof value === 'object' ? JSON.stringify(value) : String(value);

export function CatalogMergeDialog({ places, initial, onClose, onChange }: {
    places: readonly PlaceDraft[];
    initial: readonly [string, string];
    onClose: () => void;
    onChange: () => Promise<void>;
}) {
    const [sourceId, setSourceId] = useState(initial[0]);
    const [targetId, setTargetId] = useState(initial[1]);
    const [fields, setFields] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const confirm = useConfirm();
    const source = places.find(place => place.id === sourceId);
    const target = places.find(place => place.id === targetId);
    const choices = source && target ? catalogImportChanges(source, target).filter(field =>
        !['장소명', '이미지 경로'].includes(field.label) && catalogImportHasValue(source, field)) : [];
    const close = () => { if (!busy) onClose(); };

    async function merge() {
        if (!source || !target || source.id === target.id || busy) return;
        setBusy(true);
        setError('');
        try {
            const usage = await readCatalogPlaceUsage(source.id);
            if (!await confirm({
                title: `‘${source.name}’을(를) ‘${target.name}’에 병합할까요?`,
                message: `여행 ${usage.trips}개 · 일정 ${usage.stops}건 · 후보 ${usage.candidates}건 · 북마크 ${usage.bookmarks}건의 연결을 옮깁니다.\n일정의 좌표·메모와 기준 장소 사진은 유지합니다. 원본은 병합 기록과 함께 보관합니다.`,
                confirmLabel: '병합', danger: true,
            })) return;
            const selected = choices.filter(field => fields.includes(field.label));
            await mergeCatalogPlaces(source.id, target.id, usage, catalogImportValues(source, selected), catalogImportValues(target, selected));
            await onChange();
            onClose();
        } catch (problem) { setError(errorMessage(problem, '장소를 병합하지 못했습니다.')); }
        finally { setBusy(false); }
    }

    function selector(label: string, value: string, exclude: string, select: (id: string) => void) {
        return <label className="grid gap-1 text-sm font-semibold">{label}
            <select value={value} className="place-field" disabled={busy} onChange={event => { select(event.target.value); setFields([]); }}>
                <option value="">장소 선택</option>
                {places.filter(place => place.id !== exclude).map(place => <option value={place.id} key={place.id}>
                    {[place.name, place.address || place.local_name, place.closed_at ? '폐업' : ''].filter(Boolean).join(' · ')}
                </option>)}
            </select>
        </label>;
    }
    return <Modal open labelledBy="catalog-merge-title" onClose={close} onCancel={close} size="wide">
        <ModalHead id="catalog-merge-title" title="중복 장소 병합" onClose={close} />
        <div className="grid gap-3 p-4">
            <div className="grid gap-2 sm:grid-cols-2">
                {selector('보관할 원본 장소', sourceId, targetId, setSourceId)}
                {selector('연결을 받을 기준 장소', targetId, sourceId, setTargetId)}
            </div>
            {source && target && <button type="button" className="btn btn-outline justify-self-start" disabled={busy} onClick={() => {
                setSourceId(targetId); setTargetId(sourceId); setFields([]);
            }}>원본과 기준 바꾸기</button>}
            <p className="text-sm text-muted">선택한 필드는 기준 장소의 초안에 복사됩니다. 기준 사진과 원본 자료는 그대로 보관됩니다.</p>
            {choices.map(field => <label key={field.label} className="flex items-start gap-2 border-t border-line py-2 text-sm">
                <input type="checkbox" checked={fields.includes(field.label)} disabled={busy} onChange={event => setFields(current =>
                    event.target.checked ? [...current, field.label] : current.filter(item => item !== field.label))} />
                <span className="min-w-0 break-words"><strong>{field.label}</strong>
                    <span className="block text-muted">기준 {field.keys.map(key => show(target?.[key])).join(' / ')}</span>
                    <span className="block">원본 {field.keys.map(key => show(source?.[key])).join(' / ')}</span>
                </span>
            </label>)}
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        </div>
        <ModalFooter><button type="button" className="btn btn-primary" disabled={!source || !target || busy} onClick={() => void merge()}>
            {busy ? '처리 중…' : '영향 확인 및 병합'}
        </button></ModalFooter>
    </Modal>;
}
