import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, ChevronRight, ClipboardList, Search } from 'lucide-react';
import { catalogHealth } from '../lib/catalogHealth';
import { readWorkspaceSummary } from '../lib/catalogWorkspace';
import type { CatalogPublication } from '../lib/catalogPublication';
import type { PlaceDraft } from '../lib/placeCatalog';
import { matchesPlaceSearch, placeSearchKeyword } from '../lib/placeSearchText';
import { Modal, ModalHead } from './Modal';
import { ALL_CATALOG_REGIONS, matchesCatalogRegion } from '../lib/catalogRegions';
import { categoryMatches } from '../lib/placeCategories';
import { useCatalogRegions } from '../hooks/useCatalogRegions';
import { CatalogRegionFilters } from './CatalogRegionFilters';
import { PlaceCategoryChips } from './PlaceCategoryChips';

type Section = 'pending' | 'position' | 'address' | 'duplicates' | 'closed' | 'merged';

export function CatalogAdminDashboard({ drafts, merged, trashed, publications, taskOpen, onClose, backTo, onEdit, onMerge, onReports, onHistory, onFailures, onCorrect }: {
    drafts: readonly PlaceDraft[];
    merged: readonly PlaceDraft[];
    trashed: readonly PlaceDraft[];
    publications: ReadonlyMap<string, CatalogPublication>;
    taskOpen: boolean;
    onClose: () => void;
    backTo?: string;
    onEdit: (id: string) => void;
    onMerge: (first: string, second: string) => void;
    onReports: (ids?: readonly string[]) => void;
    onHistory: (ids?: readonly string[]) => void;
    onFailures: (ids?: readonly string[]) => void;
    onCorrect: (ids: readonly string[]) => void;
}) {
    const [summary, setSummary] = useState<{ scope?: readonly string[]; counts: Awaited<ReturnType<typeof readWorkspaceSummary>> }>();
    const [summaryFailed, setSummaryFailed] = useState(false);
    const [section, setSection] = useState<Section>('pending');
    const [search, setSearch] = useState('');
    const [region, setRegion] = useState(ALL_CATALOG_REGIONS);
    const [categories, setCategories] = useState<string[]>([]);
    const { regions } = useCatalogRegions();
    const filtersActive = Boolean(region.region || categories.length);
    const placeIds = useMemo(() => filtersActive ? [...drafts, ...merged, ...trashed]
        .filter(place => categoryMatches(place.category, categories) && matchesCatalogRegion(place, region, regions))
        .map(place => place.id) : undefined, [drafts, merged, trashed, categories, region, regions, filtersActive]);
    useEffect(() => {
        if (taskOpen) return;
        let active = true;
        void readWorkspaceSummary(placeIds).then(counts => {
            if (active) { setSummary({ scope: placeIds, counts }); setSummaryFailed(false); }
        }).catch(() => { if (active) setSummaryFailed(true); });
        return () => { active = false; };
    }, [taskOpen, placeIds]);
    const counts = summary?.scope === placeIds ? summary?.counts : undefined;
    const health = useMemo(() => catalogHealth(drafts, publications), [drafts, publications]);
    const scope = useMemo(() => placeIds && new Set(placeIds), [placeIds]);
    const inScope = (place: PlaceDraft) => !scope || scope.has(place.id);
    const groups = [
        { id: 'pending', label: '공개 대기', places: health.pending.filter(inScope) },
        { id: 'position', label: '좌표 누락', places: health.missingPosition.filter(inScope) },
        { id: 'address', label: '주소 누락', places: health.missingAddress.filter(inScope) },
        { id: 'duplicates', label: '중복 의심', places: health.duplicates.filter(([a, b]) => inScope(a) || inScope(b)) },
        { id: 'closed', label: '폐업', places: health.closed.filter(inScope) },
        { id: 'merged', label: '병합 보관', places: merged.filter(inScope) },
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
    return <Modal open onClose={onClose} labelledBy="catalog-dashboard-title" size="wide" scroll="body">
        <div className="flex max-h-[inherit] flex-col">
            <ModalHead id="catalog-dashboard-title" title="작업 현황" icon={<ClipboardList className="size-5 text-primary-ink" aria-hidden="true" />} onClose={onClose} backTo={backTo} />
            <div className="shrink-0 border-b border-line px-3 py-3 sm:px-5">
                <div className="grid grid-cols-3 gap-2">{links.map(link => <button key={link.label} type="button" onClick={() => link.action(placeIds)}
                    className="grid min-h-16 min-w-0 content-between gap-1 rounded-xl border border-line bg-bg px-2 py-2 text-left hover:border-primary sm:px-3">
                    <span className="flex items-start justify-between gap-1 text-xs font-semibold text-muted sm:text-sm">{link.label}<ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" /></span>
                    <span className="text-lg font-bold tabular-nums">{link.count ?? '—'}</span>
                </button>)}</div>
                {summaryFailed && <p role="status" className="mt-2 text-xs text-muted">제보·이력 건수를 불러오지 못했습니다.</p>}
                <details className="mt-2 rounded-lg border border-line px-2 py-1.5">
                    <summary className="cursor-pointer text-sm font-semibold">지역·카테고리 필터{filtersActive && ' · 적용 중'}</summary>
                    <div className="mt-2 grid gap-2">
                        <CatalogRegionFilters value={region} onChange={setRegion} />
                        <PlaceCategoryChips value={categories} onChange={setCategories} scroll />
                        {filtersActive && <button type="button" className="btn btn-outline btn-sm justify-self-start" onClick={() => {
                            setRegion(ALL_CATALOG_REGIONS); setCategories([]);
                        }}>필터 초기화</button>}
                    </div>
                </details>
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
                    <div className="flex items-center gap-2">
                        <span className="text-xs text-muted">{rows.length}{active.id === 'duplicates' ? '쌍' : '곳'}</span>
                        {active.id === 'position' && rows.length > 0 && <button type="button" className="btn btn-outline btn-sm"
                            onClick={() => onCorrect(rows.map(row => row.id))}>표시 장소 좌표 보정</button>}
                    </div>
                </div>
                {active.id === 'duplicates' && <p className="mt-1 text-xs text-muted">이름이 같고 80m 이내에 있는 장소입니다.</p>}
                {!rows.length && <p className="py-8 text-center text-sm text-muted">{query || filtersActive ? '조건에 맞는 장소가 없습니다.' : '확인할 항목이 없습니다.'}</p>}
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
