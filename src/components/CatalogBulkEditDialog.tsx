import { getCatalogCategories, isPlaceCategory, placeCategoryGroup } from '../lib/placeCategories';
import { useState } from 'react';
import { useConfirm } from '../hooks/useConfirm';
import { applyCatalogImport, trashCatalogPlace } from '../lib/catalogAdmin';
import { errorMessage } from '../lib/errors';
import type { PlaceDraft } from '../lib/placeCatalog';
import { setCatalogClosure, setCatalogPublication } from '../lib/catalogWorkspace';
import type { CandidateCategory } from '../types';
import { isStopIcon, STOP_ICON_LABELS } from '../lib/stopIcons';
import { DEFAULT_ICON_COLOR } from '../lib/iconColors';
import { CatalogRegionFilters } from './CatalogRegionFilters';
import { PlaceCategoryOptions } from './PlaceCategoryOptions';
import { Modal, ModalFooter, ModalHead } from './Modal';

const actions = {
    category: { label: '카테고리 변경', message: '변경을 초안에 저장합니다.' },
    region: { label: '지역 변경', message: '변경을 초안에 저장합니다.' },
    icon: { label: '지도 아이콘 변경', message: '변경을 초안에 저장합니다.' },
    publish: { label: '공개', message: '선택한 장소의 현재 초안 전체를 공개합니다.' },
    unpublish: { label: '공개 중단', message: '장소 탐색과 사용자의 공개 상세에서 숨겨집니다.' },
    close: { label: '폐업 표시', message: '장소 탐색에서 숨기고 기존 일정과 북마크에 폐업을 표시합니다.' },
    reopen: { label: '폐업 표시 해제', message: '폐업 표시를 해제합니다. 공개 중인 장소는 다시 탐색할 수 있습니다.' },
    trash: { label: '휴지통으로 이동', message: '장소 탐색에서 숨겨집니다. 여행 일정·후보와 북마크 연결은 유지되며 휴지통에서 복구할 수 있습니다.' },
} as const;
type Action = keyof typeof actions;

export function CatalogBulkEditDialog({ places, onClose, backTo, onChange }: {
    places: readonly PlaceDraft[];
    onClose: () => void;
    backTo?: string;
    onChange: () => Promise<void>;
}) {
    const confirm = useConfirm();
    const [selected, setSelected] = useState<string[]>([]);
    const [action, setAction] = useState<Action>('category');
    const [category, setCategory] = useState<CandidateCategory>(() => getCatalogCategories()[0]?.key ?? 'sightseeing');
    const [icon, setIcon] = useState('');
    const [color, setColor] = useState(DEFAULT_ICON_COLOR);
    const [region, setRegion] = useState({ region: '', area: '' });
    const [busy, setBusy] = useState(false);
    const [results, setResults] = useState<{ count: number; skipped: number; failures: string[]; reloadFailed: boolean }>();
    const close = () => { if (!busy) onClose(); };
    const picked = places.filter(place => selected.includes(place.id));
    const { label, message } = actions[action];

    async function apply() {
        if (busy || !picked.length || !await confirm({
            title: `${picked.length}곳에 ‘${label}’ 작업을 적용할까요?`,
            message,
            confirmLabel: action === 'trash' ? label : '일괄 적용',
            danger: action === 'trash' || action === 'unpublish',
        })) return;
        setBusy(true);
        setResults(undefined);
        const failures: string[] = [];
        const failedIds: string[] = [];
        let count = 0;
        let skipped = 0;
        const batch = crypto.randomUUID();
        const patch = action === 'region' ? { region_id: region.region || null, area_id: region.region && region.area ? region.region + ':' + region.area : null }
            : action === 'icon' ? { icon: isStopIcon(icon) ? icon : null, icon_color: color } : { category };
        for (const place of picked) {
            try {
                if (action === 'publish' || action === 'unpublish') await setCatalogPublication(place.id, action === 'publish');
                else if (action === 'trash') await trashCatalogPlace(place.id);
                else if (action === 'close' || action === 'reopen') {
                    if (Boolean(place.closed_at) === (action === 'close')) { skipped++; continue; }
                    await setCatalogClosure(place.id, action === 'close');
                } else {
                    const before = Object.fromEntries(Object.keys(patch).map(key => [key, place[key as keyof PlaceDraft] ?? null]));
                    if (Object.entries(patch).every(([key, value]) => before[key] === value)) { skipped++; continue; }
                    await applyCatalogImport(batch, place.id, patch, before);
                }
                count++;
            } catch (problem) {
                failedIds.push(place.id);
                failures.push(place.name + ' · ' + errorMessage(problem, '처리 실패'));
            }
        }
        let reloadFailed = false;
        try { await onChange(); }
        catch { reloadFailed = true; }
        setSelected(failedIds);
        setResults({ count, skipped, failures, reloadFailed });
        setBusy(false);
    }

    return <Modal open labelledBy="catalog-bulk-title" onClose={close} onCancel={close} size="wide">
        <ModalHead id="catalog-bulk-title" title="장소 선택 일괄 편집" onClose={close} backTo={backTo} />
        <fieldset className="grid gap-3 p-4" disabled={busy}>
            <label className="grid gap-1 text-sm font-semibold">변경 항목
                <select className="place-field" value={action} onChange={event => setAction(event.target.value as Action)}>
                    {Object.entries(actions).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
                </select>
            </label>
            <p className="text-sm text-muted">{message}</p>
            {action === 'category' && <select aria-label="일괄 카테고리" className="place-field" value={category} onChange={event => {
                if (isPlaceCategory(event.target.value)) setCategory(event.target.value);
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
                <input type="checkbox" checked={places.length > 0 && picked.length === places.length}
                    onChange={event => setSelected(event.target.checked ? places.map(place => place.id) : [])} /> 현재 필터 결과 모두 선택 ({places.length})
            </label>
            <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-lg border border-line">{places.map(place =>
                <li key={place.id}><label className="flex min-h-11 items-center gap-2 px-3 text-sm">
                    <input type="checkbox" checked={selected.includes(place.id)} onChange={event => setSelected(items =>
                        event.target.checked ? [...items, place.id] : items.filter(id => id !== place.id))} />{place.name}
                </label></li>)}</ul>
            {results && <div role="status" className="text-sm">
                <p>적용 {results.count}곳 · 변경 없음 {results.skipped}곳 · 실패 {results.failures.length}곳</p>
                {results.failures.length > 0 && <ul className="text-danger">{results.failures.map((failure, index) => <li key={index}>{failure}</li>)}</ul>}
                {results.reloadFailed && <p className="text-danger">장소 목록을 새로고침해 반영 결과를 확인해 주세요.</p>}
            </div>}
        </fieldset>
        <ModalFooter><button type="button" className={action === 'trash' ? 'btn btn-danger' : 'btn btn-primary'}
            disabled={busy || !picked.length || (action === 'category' && !placeCategoryGroup(category))} onClick={() => void apply()}>
            {busy ? '처리 중…' : action === 'trash' ? `${picked.length}곳 휴지통으로 이동` : `${picked.length}곳 일괄 적용`}
        </button></ModalFooter>
    </Modal>;
}
