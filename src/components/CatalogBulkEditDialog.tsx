import { useState } from 'react';
import { useConfirm } from '../hooks/useConfirm';
import { applyCatalogImport } from '../lib/catalogAdmin';
import { errorMessage } from '../lib/errors';
import type { PlaceDraft } from '../lib/placeCatalog';
import { setCatalogPublication } from '../lib/catalogWorkspace';
import type { CandidateCategory } from '../types';
import { isStopIcon, STOP_ICON_LABELS } from '../lib/stopIcons';
import { DEFAULT_ICON_COLOR } from '../lib/iconColors';
import { CatalogRegionFilters } from './CatalogRegionFilters';
import { PlaceCategoryOptions } from './PlaceCategoryOptions';
import { Modal, ModalFooter, ModalHead } from './Modal';

type Action = 'category' | 'region' | 'icon' | 'publish' | 'unpublish';
const actionNames = { category: '카테고리', region: '지역', icon: '지도 아이콘', publish: '공개', unpublish: '공개 중단' };

export function CatalogBulkEditDialog({ places, onClose, backTo, onChange }: {
    places: readonly PlaceDraft[];
    onClose: () => void;
    backTo?: string;
    onChange: () => Promise<void>;
}) {
    const confirm = useConfirm();
    const [selected, setSelected] = useState<string[]>([]);
    const [action, setAction] = useState<Action>('category');
    const [category, setCategory] = useState<CandidateCategory>('sightseeing');
    const [icon, setIcon] = useState('');
    const [color, setColor] = useState(DEFAULT_ICON_COLOR);
    const [region, setRegion] = useState({ region: '', area: '' });
    const [busy, setBusy] = useState(false);
    const [results, setResults] = useState<{ count: number; failures: string[] }>();
    const close = () => { if (!busy) onClose(); };

    async function apply() {
        const picked = places.filter(place => selected.includes(place.id));
        if (busy || !picked.length || !await confirm({
            title: `${picked.length}곳의 ${actionNames[action]}를 변경할까요?`,
            message: action === 'publish' ? '선택한 장소의 현재 초안 전체를 공개합니다.' :
                action === 'unpublish' ? '장소 탐색과 사용자의 공개 상세에서 숨겨집니다.' : '변경을 초안에 저장합니다.',
            confirmLabel: '일괄 적용',
        })) return;
        setBusy(true);
        setResults(undefined);
        const failures: string[] = [];
        const batch = crypto.randomUUID();
        const patch = action === 'region' ? { region_id: region.region || null, area_id: region.region && region.area ? region.region + ':' + region.area : null }
            : action === 'icon' ? { icon: isStopIcon(icon) ? icon : null, icon_color: color } : { category };
        for (const place of picked) {
            try {
                if (action === 'publish' || action === 'unpublish') await setCatalogPublication(place.id, action === 'publish');
                else {
                    const before = Object.fromEntries(Object.keys(patch).map(key => [key, place[key as keyof PlaceDraft] ?? null]));
                    if (Object.entries(patch).every(([key, value]) => before[key] === value)) continue;
                    await applyCatalogImport(batch, place.id, patch, before);
                }
            } catch (problem) { failures.push(place.name + ' · ' + errorMessage(problem, '처리 실패')); }
        }
        try { await onChange(); }
        catch { failures.push('장소 목록을 새로고침해 반영 결과를 확인해 주세요.'); }
        setSelected([]);
        setResults({ count: picked.length, failures });
        setBusy(false);
    }

    return <Modal open labelledBy="catalog-bulk-title" onClose={close} onCancel={close} size="wide">
        <ModalHead id="catalog-bulk-title" title="장소 선택 일괄 편집" onClose={close} backTo={backTo} />
        <fieldset className="grid gap-3 p-4" disabled={busy}>
            <label className="grid gap-1 text-sm font-semibold">변경 항목
                <select className="place-field" value={action} onChange={event => setAction(event.target.value as Action)}>
                    {Object.entries(actionNames).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                </select>
            </label>
            {action === 'category' && <select aria-label="일괄 카테고리" className="place-field" value={category} onChange={event => {
                if (isStopIcon(event.target.value)) setCategory(event.target.value);
            }}><PlaceCategoryOptions /></select>}
            {action === 'region' && <CatalogRegionFilters assignment optional value={region} onChange={setRegion} />}
            {action === 'icon' && <div className="grid grid-cols-[1fr_auto] gap-2">
                <select aria-label="일괄 아이콘" className="place-field" value={icon} onChange={event => setIcon(event.target.value)}>
                    <option value="">카테고리 기본 아이콘</option>
                    {Object.entries(STOP_ICON_LABELS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                </select>
                <input type="color" aria-label="일괄 아이콘 색상" value={color} onChange={event => setColor(event.target.value)} />
            </div>}
            <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={places.length > 0 && selected.length === places.length}
                    onChange={event => setSelected(event.target.checked ? places.map(place => place.id) : [])} /> 현재 필터 결과 모두 선택 ({places.length})
            </label>
            <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-lg border border-line">{places.map(place =>
                <li key={place.id}><label className="flex min-h-11 items-center gap-2 px-3 text-sm">
                    <input type="checkbox" checked={selected.includes(place.id)} onChange={event => setSelected(items =>
                        event.target.checked ? [...items, place.id] : items.filter(id => id !== place.id))} />{place.name}
                </label></li>)}</ul>
            {results && <div role="status" className="text-sm">
                <p>{results.count}곳 처리 · 실패 {results.failures.length}건</p>
                {results.failures.length > 0 && <ul className="text-danger">{results.failures.map(message => <li key={message}>{message}</li>)}</ul>}
            </div>}
        </fieldset>
        <ModalFooter><button type="button" className="btn btn-primary" disabled={busy || !selected.length} onClick={() => void apply()}>
            {busy ? '처리 중…' : `${selected.length}곳 일괄 적용`}
        </button></ModalFooter>
    </Modal>;
}
