import { useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { useConfirm } from '../hooks/useConfirm';
import { readCatalogPlaceUsage } from '../lib/catalogAdmin';
import { formatCatalogFieldValue, catalogImportChanges, catalogImportHasValue, catalogImportValues } from '../lib/catalogDataImport';
import { mergeCatalogPlaces } from '../lib/catalogWorkspace';
import { errorMessage } from '../lib/errors';
import type { PlaceDraft } from '../lib/placeCatalog';
import { matchesPlaceSearch, placeSearchKeyword } from '../lib/placeSearchText';
import { Modal, ModalFooter, ModalHead } from './Modal';


export function CatalogMergeDialog({ places, initial, onClose, backTo, onChange }: {
    places: readonly PlaceDraft[];
    initial: readonly [string, string];
    onClose: () => void;
    backTo?: string;
    onChange: () => Promise<void>;
}) {
    const [sourceId, setSourceId] = useState(initial[0]);
    const [targetId, setTargetId] = useState(initial[1]);
    const [fields, setFields] = useState<string[]>([]);
    const [mode, setMode] = useState<'links' | 'fields'>('links');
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
            const selected = mode === 'fields' ? choices.filter(field => fields.includes(field.label)) : [];
            if (!await confirm({
                title: `‘${source.name}’을(를) ‘${target.name}’에 병합할까요?`,
                message: `여행 ${usage.trips}개 · 일정 ${usage.stops}건 · 후보 ${usage.candidates}건 · 북마크 ${usage.bookmarks}건의 연결을 옮깁니다.\n${selected.length
                    ? '기준 장소의 초안에 복사할 항목: ' + selected.map(field => field.label).join(', ')
                    : '기준 장소의 상세 정보를 유지합니다.'}\n일정의 좌표·메모와 기준 장소 사진은 유지합니다. 원본은 병합 기록에 보관합니다.`,
                confirmLabel: '병합', danger: true,
            })) return;
            await mergeCatalogPlaces(source.id, target.id, usage, catalogImportValues(source, selected), catalogImportValues(target, selected));
            await onChange();
            onClose();
        } catch (problem) { setError(errorMessage(problem, '장소를 병합하지 못했습니다.')); }
        finally { setBusy(false); }
    }

    function choose(setPlace: (id: string) => void, id: string) {
        setPlace(id);
        setFields([]);
    }
    return <Modal open labelledBy="catalog-merge-title" onClose={close} onCancel={close} size="wide">
        <ModalHead id="catalog-merge-title" title="중복 장소 병합" onClose={close} backTo={backTo} />
        <div className="grid gap-4 p-4 sm:p-5">
            <div className="grid gap-3 sm:grid-cols-2">
                <MergePlacePicker label="원본 장소" hint="병합 뒤 작업 이력에 보관할 장소" places={places} value={sourceId} exclude={targetId}
                    disabled={busy} onChange={id => choose(setSourceId, id)} />
                <MergePlacePicker label="기준 장소" hint="목록에 남겨 연결을 받을 장소" places={places} value={targetId} exclude={sourceId}
                    disabled={busy} onChange={id => choose(setTargetId, id)} />
            </div>
            {source && target && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary-soft p-3 text-sm">
                <p className="min-w-0 wrap-anywhere"><strong>{source.name}</strong>의 연결을 <strong>{target.name}</strong>(으)로 옮깁니다.</p>
                <button type="button" className="btn btn-outline" disabled={busy} onClick={() => {
                    setSourceId(targetId); setTargetId(sourceId); setFields([]);
                }}><ArrowRightLeft className="size-4" aria-hidden="true" />방향 바꾸기</button>
            </div>}
            <fieldset disabled={busy} className="grid gap-2">
                <legend className="mb-2 text-sm font-semibold">병합 방식</legend>
                <label className="flex min-h-11 items-start gap-2 rounded-lg border border-line p-3 text-sm">
                    <input type="radio" name="merge-mode" checked={mode === 'links'} onChange={() => setMode('links')} />
                    <span><strong>연결만 병합</strong><span className="block text-muted">일정·후보·북마크를 기준 장소로 옮기고 기준 장소 정보를 유지합니다.</span></span>
                </label>
                <label className="flex min-h-11 items-start gap-2 rounded-lg border border-line p-3 text-sm">
                    <input type="radio" name="merge-mode" checked={mode === 'fields'} onChange={() => setMode('fields')} />
                    <span><strong>정보를 골라 병합</strong><span className="block text-muted">연결도 옮기고 원본에서 선택한 정보만 기준 장소의 초안에 복사합니다.</span></span>
                </label>
            </fieldset>
            {mode === 'fields' && (choices.length ? <fieldset disabled={busy} className="min-w-0">
                <legend className="text-sm font-semibold">원본에서 복사할 정보</legend>
                {choices.map(field => <label key={field.label} className="flex items-start gap-2 border-t border-line py-2 text-sm">
                <input type="checkbox" checked={fields.includes(field.label)} disabled={busy} onChange={event => setFields(current =>
                    event.target.checked ? [...current, field.label] : current.filter(item => item !== field.label))} />
                <span className="min-w-0 break-words"><strong>{field.label}</strong>
                    <span className="block text-muted">기준 {field.keys.map(key => formatCatalogFieldValue(target?.[key])).join(' / ')}</span>
                    <span className="block">원본 {field.keys.map(key => formatCatalogFieldValue(source?.[key])).join(' / ')}</span>
                </span>
                </label>)}
            </fieldset> : <p className="text-sm text-muted">{source && target ? '복사할 수 있는 다른 정보가 없습니다. 연결만 병합할 수 있습니다.' : '원본과 기준 장소를 모두 선택하면 복사할 정보를 비교할 수 있습니다.'}</p>)}
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        </div>
        <ModalFooter><button type="button" className="btn btn-primary"
            disabled={!source || !target || busy || (mode === 'fields' && !fields.length)} onClick={() => void merge()}>
            {busy ? '처리 중…' : '영향 확인 및 병합'}
        </button></ModalFooter>
    </Modal>;
}

function MergePlacePicker({ label, hint, value, exclude, places, disabled, onChange }: {
    label: string; hint: string; value: string; exclude: string; places: readonly PlaceDraft[];
    disabled: boolean; onChange: (id: string) => void;
}) {
    const [query, setQuery] = useState('');
    const keyword = placeSearchKeyword(query);
    const matches = places.filter(place => place.id !== exclude && matchesPlaceSearch(keyword, [place.name, place.local_name, place.address]));
    const selected = places.find(place => place.id === value);
    const options = selected && !matches.some(place => place.id === selected.id) ? [selected, ...matches] : matches;
    return <fieldset disabled={disabled} className="grid min-w-0 gap-2 rounded-xl border border-line p-3">
        <legend className="px-1 text-sm font-semibold">{label}</legend>
        <p className="text-sm text-muted">{hint}</p>
        <input type="search" className="place-field" aria-label={`${label} 검색`} placeholder="장소명·현지어·주소"
            value={query} onChange={event => setQuery(event.target.value)} />
        <select aria-label={`${label} 선택`} className="place-field" value={value} onChange={event => {
            onChange(event.target.value);
            setQuery('');
        }}>
            <option value="">{matches.length ? `장소 선택 (${matches.length}곳)` : '검색 결과 없음'}</option>
            {options.map(place => <option value={place.id} key={place.id}>
                {[place.name, place.address || place.local_name, place.closed_at ? '폐업' : ''].filter(Boolean).join(' · ')}
            </option>)}
        </select>
        {keyword && !matches.length && selected && <p role="status" className="text-xs text-muted">검색 결과가 없습니다. 기존 선택을 유지합니다.</p>}
    </fieldset>;
}
