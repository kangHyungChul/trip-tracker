import type { LatLng } from '../lib/coordinates';
import { isLatLng } from '../lib/coordinates';
import { errorMessage } from '../lib/errors';
import { useEffect, useRef, useState } from 'react';
import { resolveLocationWithFallback, type FoundPlace } from '../lib/placeLookup';
import type { PlaceDraft } from '../lib/placeCatalog';
import { ExternalLink } from './common';
import { Modal, ModalFooter, ModalHead } from './Modal';
import { gmaps } from '../lib/links';

type Result = FoundPlace | string;
const display = (lat: number | null, lng: number | null) => lat === null || lng === null ? '좌표 없음' : `${lat}, ${lng}`;

async function lookup(input: string, fallback?: string, bias?: LatLng): Promise<FoundPlace> {
    const direct = input.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    const place = direct ? { lat: Number(direct[1]), lng: Number(direct[2]), name: '직접 입력', address: '' } : await resolveLocationWithFallback(input, fallback, bias);
    if (!place) throw new Error('장소를 찾지 못했습니다. 이름, 지도 URL 또는 좌표를 다시 입력하세요.');
    if (!isLatLng(place)) throw new Error('좌표 범위를 확인하세요.');
    return place;
}

export function CatalogCoordinateCorrection({ drafts, onClose, backTo, onApply }: {
    drafts: readonly PlaceDraft[];
    onClose: () => void;
    backTo?: string;
    onApply: (draft: PlaceDraft, point: LatLng) => Promise<void>;
}) {
    const [targets] = useState(() => drafts.map(draft => ({
        draft, key: draft.id, label: draft.name, lat: draft.lat, lng: draft.lng,
        query: [draft.local_name.trim() || draft.name, draft.address].filter(Boolean).join(' '),
        fallbackQuery: draft.local_name.trim() && draft.local_name.trim() !== draft.name.trim()
            ? [draft.name, draft.address].filter(Boolean).join(' ') : undefined,
        bias: isLatLng(draft) && (draft.lat || draft.lng) ? { lat: draft.lat, lng: draft.lng } : undefined,
    })));
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState<Set<string>>(() => new Set());
    const [saveErrors, setSaveErrors] = useState<Record<string, string>>({});
    const [status, setStatus] = useState('');
    const [inputs, setInputs] = useState<Record<string, string>>({});
    const [results, setResults] = useState<Record<string, Result>>({});
    const [chosen, setChosen] = useState<Set<string>>(() => new Set());
    const [searching, setSearching] = useState(false);
    const busy = searching || saving;
    const running = useRef(0);
    useEffect(() => () => { running.current += 1; }, []);
    const visible = targets.filter(target => !saved.has(target.key));
    const available = visible.flatMap(target => {
        const result = results[target.key];
        return result && typeof result !== 'string' && (target.lat !== result.lat || target.lng !== result.lng)
            ? [{ target, point: { lat: result.lat, lng: result.lng } }] : [];
    });

    const changes = available.filter(({ target }) => chosen.has(target.key));

    const search = async (items: typeof targets) => {
        const run = ++running.current;
        setSearching(true);
        const searchingKeys = new Set(items.map(item => item.key));
        setChosen(previous => new Set([...previous].filter(key => !searchingKeys.has(key))));
        const requests = new Map<string, Promise<FoundPlace>>();
        for (const target of items) {
            if (running.current !== run) return;
            const input = (inputs[target.key] ?? target.query).trim();
            const fallback = input === target.query ? target.fallbackQuery : undefined;
            const key = JSON.stringify([input, fallback, target.bias]);
            try {
                if (!input) throw new Error('장소 이름, 지도 URL 또는 위도, 경도를 입력하세요.');
                const request = requests.get(key) ?? lookup(input, fallback, target.bias);
                requests.set(key, request);
                const result = await request;
                if (running.current === run) setResults(previous => ({ ...previous, [target.key]: result }));
            } catch (error) {
                if (running.current === run) setResults(previous => ({ ...previous, [target.key]: errorMessage(error, '검색 실패') }));
            }
        }
        if (running.current === run) setSearching(false);
    };

    async function save() {
        setSaving(true);
        setStatus('');
        const success = new Set<string>();
        const failures: Record<string, string> = {};
        for (const { target, point } of changes) {
            try {
                await onApply(target.draft, point);
                success.add(target.key);
            } catch (error) {
                failures[target.key] = errorMessage(error, '좌표를 저장하지 못했습니다.');
            }
        }
        setSaved(previous => new Set([...previous, ...success]));
        setSaveErrors(failures);
        const failed = Object.keys(failures).length;
        setStatus(success.size + '곳 저장 완료' + (failed ? ' · ' + failed + '곳 저장 실패' : ''));
        setSaving(false);
    }

    const close = () => { if (!saving) onClose(); };
    return <Modal open onClose={close} onCancel={close} labelledBy="coordinate-heading">
        <ModalHead id="coordinate-heading" title="장소 좌표 일괄 보정" onClose={close} backTo={backTo} />
        <div className="space-y-3 p-5">
            <p className="text-sm text-muted">현재 목록 필터에 해당하는 {targets.length}곳을 대상으로 합니다. 검색 결과를 확인한 뒤 저장할 장소를 선택하세요. 공개 중인 장소의 좌표는 저장 즉시 사용자 지도에 반영됩니다.</p>
            <div className="flex flex-wrap items-center gap-3">
                <button type="button" className="btn btn-outline" disabled={busy || !visible.length} onClick={() => void search(visible)}>{searching ? '좌표 조회 중…' : '전체 좌표 조회'}</button>
                {!!available.length && <button type="button" className="btn btn-outline" disabled={busy} onClick={() => {
                    setChosen(changes.length === available.length ? new Set() : new Set(available.map(({ target }) => target.key)));
                }}>{changes.length === available.length ? '선택 해제' : '변경 좌표 전체 선택'}</button>}
                {searching && <button type="button" className="btn btn-outline" onClick={() => { running.current += 1; setSearching(false); }}>조회 중지</button>}
            </div>
            {status && <p role="status" className="text-sm font-semibold">{status}</p>}
            {!visible.length && <p className="text-sm text-muted">보정할 장소가 없습니다.</p>}
            {visible.map(target => {
                const result = results[target.key];
                const found = result && typeof result !== 'string' ? result : undefined;
                const changed = found && (found.lat !== target.lat || found.lng !== target.lng);
                return <div key={target.key} className="rounded-xl border border-line p-3 text-sm">
                    <label className="flex items-center gap-2 font-semibold"><input type="checkbox" disabled={!changed || busy} checked={!!changed && chosen.has(target.key)} onChange={event => {
                        const checked = event.target.checked;
                        setChosen(previous => { const next = new Set(previous); if (checked) next.add(target.key); else next.delete(target.key); return next; });
                    }} />{target.label}</label>
                    <div className="my-2 flex gap-2">
                        <input className="min-w-0 flex-1" aria-label={`${target.label} 검색어 또는 좌표`} value={inputs[target.key] ?? target.query} disabled={busy}
                            onChange={event => {
                                const value = event.target.value;
                                setInputs(previous => ({ ...previous, [target.key]: value }));
                                setResults(previous => { const next = { ...previous }; delete next[target.key]; return next; });
                                setChosen(previous => { const next = new Set(previous); next.delete(target.key); return next; });
                            }} />
                        <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => void search([target])}>조회</button>
                    </div>
                    {target.fallbackQuery && <p className="text-muted">후속 검색어 {target.fallbackQuery}</p>}
                    <p className="text-muted">기존 {display(target.lat, target.lng)}</p>
                    {saveErrors[target.key] && <p role="alert" className="text-danger">{saveErrors[target.key]}</p>}
                    {typeof result === 'string' && <p className="text-danger">{result}</p>}
                    {found && <p><ExternalLink href={gmaps(display(found.lat, found.lng))}>{display(found.lat, found.lng)}</ExternalLink> · {changed ? [found.name, found.address].filter(Boolean).join(' · ') : '변경 없음'}</p>}
                </div>;
            })}
        </div>
        <ModalFooter>
            <button type="button" className="btn btn-outline" disabled={saving} onClick={close}>닫기</button>
            <button type="button" className="btn btn-primary" disabled={busy || !changes.length} onClick={() => void save()}>{saving ? '저장 중…' : changes.length + '곳 좌표 저장'}</button>
        </ModalFooter>
    </Modal>;
}
