import { useEffect, useState } from 'react';
import { catalogHealth } from '../lib/catalogHealth';
import { readWorkspaceSummary } from '../lib/catalogWorkspace';
import type { CatalogPublication } from '../lib/catalogPublication';
import type { PlaceDraft } from '../lib/placeCatalog';
import { Modal, ModalHead } from './Modal';

export function CatalogAdminDashboard({ drafts, merged, publications, onClose, onEdit, onMerge, onReports, onHistory, onFailures }: {
    drafts: readonly PlaceDraft[];
    merged: readonly PlaceDraft[];
    publications: ReadonlyMap<string, CatalogPublication>;
    onClose: () => void;
    onEdit: (id: string) => void;
    onMerge: (first: string, second: string) => void;
    onReports: () => void;
    onHistory: () => void;
    onFailures: () => void;
}) {
    const [counts, setCounts] = useState<Awaited<ReturnType<typeof readWorkspaceSummary>>>();
    useEffect(() => {
        let active = true;
        void readWorkspaceSummary().then(summary => { if (active) setCounts(summary); }).catch(() => undefined);
        return () => { active = false; };
    }, []);
    const health = catalogHealth(drafts, publications);
    const sections = [
        ['공개 대기', health.pending], ['좌표 누락', health.missingPosition],
        ['주소 누락', health.missingAddress], ['폐업', health.closed],
    ] as const;
    return <Modal open onClose={onClose} labelledBy="catalog-dashboard-title" size="wide">
        <ModalHead id="catalog-dashboard-title" title="관리자 작업 현황" onClose={onClose} />
        <div className="grid gap-3 p-4">
            <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-outline" onClick={onReports}>미처리 제보 {counts?.reports ?? '—'}</button>
                <button type="button" className="btn btn-outline" onClick={onHistory}>작업 이력 {counts?.history ?? '—'}</button>
                <button type="button" className="btn btn-outline" onClick={onFailures}>가져오기 실패 {counts?.failures ?? '—'}</button>
            </div>
            <details className="rounded-lg border border-line p-3">
                <summary className="cursor-pointer font-semibold">중복 의심 {health.duplicates.length}쌍</summary>
                <p className="my-2 text-sm text-muted">이름이 같고 80m 이내에 있는 장소입니다.</p>
                <ul className="grid max-h-64 gap-1 overflow-y-auto">{health.duplicates.map(([a, b]) =>
                    <li key={a.id + b.id}><button type="button" className="btn btn-outline w-full justify-start text-left"
                        onClick={() => onMerge(a.id, b.id)}>{a.name} · {b.name} 비교</button></li>)}</ul>
            </details>
            {sections.map(([name, places]) => <details key={name} className="rounded-lg border border-line p-3">
                <summary className="cursor-pointer font-semibold">{name} {places.length}곳</summary>
                <ul className="mt-2 grid max-h-64 gap-1 overflow-y-auto">{places.map(place =>
                    <li key={place.id}><button type="button" className="btn btn-outline w-full justify-start text-left" onClick={() => onEdit(place.id)}>{place.name}</button></li>)}</ul>
            </details>)}
            <details className="rounded-lg border border-line p-3">
                <summary className="cursor-pointer font-semibold">보관된 병합 원본 {merged.length}곳</summary>
                <ul className="mt-2 grid gap-1 text-sm text-muted">{merged.map(source => {
                    const target = drafts.find(place => place.id === source.merged_into);
                    return <li key={source.id}>{source.name} → {target?.name ?? '다른 장소로 이동됨'}</li>;
                })}</ul>
            </details>
        </div>
    </Modal>;
}
