import { Archive, ChevronDown, Clock, GitMerge, LocateFixed, MapPin, MessageSquare, Pencil, SlidersHorizontal, Tags, TextSearch, Upload, Users } from 'lucide-react';
import { useId, useState } from 'react';
import { Dropdown } from './Dropdown';

declare const __TRIP_TRACKER_BUILD__: string;

export type CatalogOperation = 'reports' | 'history' | 'members' | 'regions' | 'categories' | 'trash';
export type CatalogExport = 'trip-json' | 'backup' | 'excel';

const exportFormats = [
    ['trip-json', '여행용 JSON'], ['backup', '관리자 장소 백업'], ['excel', 'Excel'],
] as const;

export function CatalogAdminTools({ onAction, trashCount }: { onAction: (action: CatalogOperation) => void; trashCount: number }) {
    const items = [
        ['reports', '장소·오류 제보함', MessageSquare],
        ['history', '작업 이력', Clock],
        ['regions', '지역 관리', MapPin],
        ['categories', '카테고리 관리', Tags],
        ['trash', `장소 휴지통 (${trashCount})`, Archive],
        ['members', '회원 및 권한 관리', Users],
    ] as const;
    return <Dropdown label="운영 관리" className="relative z-30 shrink-0"
        triggerClassName="btn min-h-10 gap-1 rounded-lg px-2.5 text-sm text-muted hover:bg-sunken aria-expanded:bg-sunken"
        panelClassName="mt-1 grid w-52 rounded-xl border border-line bg-paper p-1.5 shadow-pop"
        trigger={<><SlidersHorizontal className="size-4" aria-hidden="true" />운영 관리<ChevronDown className="size-3.5" aria-hidden="true" /></>}>
        {close => <>{items.map(([action, label, Icon]) => <button key={action} type="button"
            className="flex min-h-10 items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-bg"
            onClick={() => { close(); onAction(action); }}>
            <Icon className="size-4 shrink-0 text-muted" aria-hidden="true" />{label}
        </button>)}
            <span className="mt-1 border-t border-line px-3 py-2 text-xs text-muted">
                현재 빌드 <code title={__TRIP_TRACKER_BUILD__}>{__TRIP_TRACKER_BUILD__.slice(0, 8) || '개발 모드'}</code>
            </span>
        </>}
    </Dropdown>;
}

export function CatalogListActions({ count, filtered, loading, busy, canMerge, onBulk, onCorrect, onMerge, onExport, onImport, onResearch }: {
    count: number; filtered: boolean; loading: boolean; busy: boolean; canMerge: boolean;
    onBulk: () => void; onCorrect: () => void; onMerge: () => void; onExport: (format: CatalogExport) => void; onImport: () => void;
    onResearch: () => void;
}) {
    const [expanded, setExpanded] = useState(false);
    const toolsId = useId();
    const unavailable = busy || count === 0;
    const actionClass = 'btn min-h-10 gap-1.5 rounded-lg px-2.5 text-xs enabled:hover:bg-sunken';
    return <div role="group" aria-label="현재 장소 목록 작업" className="border-b border-line bg-bg/60">
        <div className="flex flex-wrap items-center justify-between gap-x-2 px-3 py-1.5 md:px-4">
            <span className="text-xs text-muted">
                {filtered ? '검색 결과' : '장소'} <strong className="font-semibold tabular-nums text-ink">{loading ? '–' : `${count}곳`}</strong>
            </span>
            <div className="ml-auto flex items-center gap-0.5">
                <button type="button" className={`${actionClass} font-semibold text-primary-ink`} disabled={unavailable} onClick={onBulk}>
                    <Pencil className="size-3.5" aria-hidden="true" />일괄 편집
                </button>
                <span className="mx-0.5 h-4 w-px bg-line" aria-hidden="true" />
                <button type="button" className={`${actionClass} aria-expanded:bg-sunken`} aria-expanded={expanded} aria-controls={toolsId} onClick={() => setExpanded(open => !open)}>
                    목록 도구 <ChevronDown className={`size-3.5 ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
            </div>
        </div>
        <div id={toolsId} hidden={!expanded}>
            <div className="grid gap-1 border-t border-line px-3 py-2 md:px-4">
                <div className="flex flex-wrap gap-1.5">
                    <button type="button" className={actionClass} disabled={busy || !canMerge} onClick={onMerge}>
                        <GitMerge className="size-3.5" aria-hidden="true" />중복 병합
                    </button>
                    <button type="button" className={actionClass} disabled={unavailable} onClick={onCorrect}>
                        <LocateFixed className="size-3.5" aria-hidden="true" />좌표 보정
                    </button>
                    <button type="button" className={actionClass} onClick={onResearch}>
                        <TextSearch className="size-3.5" aria-hidden="true" />장소 조사 프롬프트
                    </button>
                    <button type="button" className={actionClass} disabled={busy} onClick={onImport}>
                        <Upload className="size-3.5" aria-hidden="true" />JSON 가져오기
                    </button>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 border-t border-line pt-1">
                    <span className="px-2.5 text-xs font-semibold text-muted">현재 목록 내보내기</span>
                    <div className="flex flex-wrap gap-1.5">
                        {exportFormats.map(([format, label]) => <button type="button" key={format}
                            disabled={unavailable} className={actionClass} onClick={() => onExport(format)}>{label}</button>)}
                    </div>
                </div>
            </div>
        </div>
    </div>;
}
