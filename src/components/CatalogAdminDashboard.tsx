import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, ChevronRight, ClipboardList, Search } from 'lucide-react';
import { catalogHealth } from '../lib/catalogHealth';
import { readWorkspaceSummary } from '../lib/catalogWorkspace';
import type { CatalogPublication } from '../lib/catalogPublication';
import type { PlaceDraft } from '../lib/placeCatalog';
import { matchesPlaceSearch, placeSearchKeyword } from '../lib/placeSearchText';
import { Modal, ModalHead } from './Modal';

type Section = 'pending' | 'position' | 'address' | 'duplicates' | 'closed' | 'merged';

export function CatalogAdminDashboard({ drafts, merged, publications, taskOpen, onClose, onEdit, onMerge, onReports, onHistory, onFailures }: {
    drafts: readonly PlaceDraft[];
    merged: readonly PlaceDraft[];
    publications: ReadonlyMap<string, CatalogPublication>;
    taskOpen: boolean;
    onClose: () => void;
    onEdit: (id: string) => void;
    onMerge: (first: string, second: string) => void;
    onReports: () => void;
    onHistory: () => void;
    onFailures: () => void;
}) {
    const [counts, setCounts] = useState<Awaited<ReturnType<typeof readWorkspaceSummary>>>();
    const [summaryFailed, setSummaryFailed] = useState(false);
    const [section, setSection] = useState<Section>('pending');
    const [search, setSearch] = useState('');
    useEffect(() => {
        if (taskOpen) return;
        let active = true;
        void readWorkspaceSummary().then(summary => {
            if (active) { setCounts(summary); setSummaryFailed(false); }
        }).catch(() => { if (active) setSummaryFailed(true); });
        return () => { active = false; };
    }, [taskOpen]);
    const health = useMemo(() => catalogHealth(drafts, publications), [drafts, publications]);
    const groups = [
        { id: 'pending', label: '공개 대기', places: health.pending },
        { id: 'position', label: '좌표 누락', places: health.missingPosition },
        { id: 'address', label: '주소 누락', places: health.missingAddress },
        { id: 'duplicates', label: '중복 의심', places: health.duplicates },
        { id: 'closed', label: '폐업', places: health.closed },
        { id: 'merged', label: '병합 보관', places: merged },
    ] as const;
    const active = groups.find(group => group.id === section)!;
    const placeNames = useMemo(() => new Map(drafts.map(place => [place.id, place.name])), [drafts]);
    const query = placeSearchKeyword(search);
    const matches = (place: PlaceDraft) => matchesPlaceSearch(query, [place.name, place.local_name, place.address]);
    const rows = active.id === 'duplicates'
        ? active.places.filter(([a, b]) => matches(a) || matches(b)).map(([a, b]) => ({
            id: a.id + b.id, title: a.name + ' · ' + b.name, note: [a.address, b.address].filter(Boolean).join(' / '),
            action: () => onMerge(a.id, b.id), actionLabel: '비교',
        }))
        : active.places.filter(matches).map(place => ({
            id: place.id, title: place.name, note: active.id === 'merged' ? '기준 장소 · ' + (placeNames.get(place.merged_into ?? '') ?? '상세 없음')
                : place.address || place.local_name,
            action: active.id === 'merged' ? undefined : () => onEdit(place.id), actionLabel: '편집',
        }));
    const links = [
        { label: '미처리 제보', count: counts?.reports, action: onReports },
        { label: '가져오기 실패', count: counts?.failures, action: onFailures },
        { label: '작업 이력', count: counts?.history, action: onHistory },
    ];
    return <Modal open onClose={onClose} labelledBy="catalog-dashboard-title" size="wide">
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
            <ModalHead id="catalog-dashboard-title" title="작업 현황" icon={<ClipboardList className="size-5 text-primary-ink" aria-hidden="true" />} onClose={onClose} />
            <div className="shrink-0 border-b border-line px-3 py-3 sm:px-5">
                <div className="grid grid-cols-3 gap-2">{links.map(link => <button key={link.label} type="button" onClick={link.action}
                    className="grid min-h-16 min-w-0 content-between gap-1 rounded-xl border border-line bg-bg px-2 py-2 text-left hover:border-primary sm:px-3">
                    <span className="flex items-start justify-between gap-1 text-xs font-semibold text-muted sm:text-sm">{link.label}<ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" /></span>
                    <span className="text-lg font-bold tabular-nums">{link.count ?? '—'}</span>
                </button>)}</div>
                {summaryFailed && <p role="status" className="mt-2 text-xs text-muted">제보·이력 건수를 불러오지 못했습니다.</p>}
                <div role="group" aria-label="데이터 점검 분류" className="mt-3 flex gap-2 overflow-x-auto pb-1">
                    {groups.map(group => <button key={group.id} type="button" aria-pressed={section === group.id}
                        className="chip shrink-0" onClick={() => setSection(group.id)}>{group.label} <span className="tabular-nums">{group.places.length}</span></button>)}
                </div>
                <label className="relative mt-2 block">
                    <Search className="pointer-events-none absolute top-3 left-3 size-4 text-muted" aria-hidden="true" />
                    <input className="place-field w-full pl-9" type="search" aria-label="점검 장소 검색" placeholder="장소 이름 또는 주소 검색"
                        value={search} onChange={event => setSearch(event.target.value)} />
                </label>
            </div>
            <div className="min-h-0 overflow-y-auto overscroll-contain px-3 py-3 sm:px-5" key={section}>
                <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{active.label}</h3>
                    <span className="text-xs text-muted">{rows.length}{active.id === 'duplicates' ? '쌍' : '곳'}</span>
                </div>
                {active.id === 'duplicates' && <p className="mt-1 text-xs text-muted">이름이 같고 80m 이내에 있는 장소입니다.</p>}
                {!rows.length && <p className="py-8 text-center text-sm text-muted">{query ? '검색 조건에 맞는 장소가 없습니다.' : '확인할 항목이 없습니다.'}</p>}
                <ul className="mt-2 divide-y divide-line">{rows.map(row => {
                    const content = <span className="min-w-0 text-left">
                        <span className="block break-words text-sm font-semibold">{row.title}</span>
                        {row.note && <span className="block break-words text-xs text-muted">{row.note}</span>}
                    </span>;
                    return <li key={row.id}>{row.action
                        ? <button type="button" onClick={row.action} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-bg">
                            {content}<span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary-ink">{row.actionLabel}<ChevronRight className="size-4" aria-hidden="true" /></span>
                        </button> : <div className="grid min-h-12 content-center px-2 py-2">{content}</div>}</li>;
                })}</ul>
            </div>
        </div>
    </Modal>;
}
