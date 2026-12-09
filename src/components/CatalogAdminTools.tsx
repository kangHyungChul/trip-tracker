import { Archive, ChevronDown, Clock, Download, GitMerge, LocateFixed, MapPin, MessageSquare, Pencil, SlidersHorizontal, Users } from 'lucide-react';
import { Dropdown } from './Dropdown';

export type CatalogOperation = 'reports' | 'history' | 'members' | 'regions' | 'trash';
export type CatalogExport = 'trip-json' | 'backup' | 'excel';

const exportFormats = [
    ['trip-json', '여행용 JSON'], ['backup', '관리자 장소 백업'], ['excel', 'Excel'],
] as const;

export function CatalogAdminTools({ onAction, trashCount }: { onAction: (action: CatalogOperation) => void; trashCount: number }) {
    const items = [
        ['reports', '장소·오류 제보함', MessageSquare],
        ['history', '작업 이력', Clock],
        ['regions', '지역 관리', MapPin],
        ['trash', `장소 휴지통 (${trashCount})`, Archive],
        ['members', '회원 및 권한 관리', Users],
    ] as const;
    return <Dropdown label="운영 관리" className="relative z-30 shrink-0"
        triggerClassName="btn btn-outline btn-sm"
        panelClassName="mt-1 grid w-52 rounded-xl border border-line bg-paper p-1.5 shadow-pop"
        trigger={<><SlidersHorizontal className="size-4" aria-hidden="true" />운영 관리<ChevronDown className="size-3.5" aria-hidden="true" /></>}>
        {close => items.map(([action, label, Icon]) => <button key={action} type="button"
            className="flex min-h-10 items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-bg"
            onClick={() => { close(); onAction(action); }}>
            <Icon className="size-4 shrink-0 text-muted" aria-hidden="true" />{label}
        </button>)}
    </Dropdown>;
}

export function CatalogListActions({ count, busy, canMerge, onBulk, onCorrect, onMerge, onExport }: {
    count: number; busy: boolean; canMerge: boolean;
    onBulk: () => void; onCorrect: () => void; onMerge: () => void; onExport: (format: CatalogExport) => void;
}) {
    const unavailable = busy || count === 0;
    const actionClass = 'btn btn-outline min-h-10 px-2 text-xs';
    return <div role="group" aria-label="현재 장소 목록 작업" className="grid gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" className={actionClass} disabled={unavailable} onClick={onBulk}>
                <Pencil className="size-3.5" aria-hidden="true" />일괄 편집
            </button>
            <button type="button" className={actionClass} disabled={busy || !canMerge} onClick={onMerge}>
                <GitMerge className="size-3.5" aria-hidden="true" />중복 병합
            </button>
            <button type="button" className={actionClass} disabled={unavailable} onClick={onCorrect}>
                <LocateFixed className="size-3.5" aria-hidden="true" />좌표 보정
            </button>
            <details className="group basis-full">
                <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg px-2 text-sm font-medium hover:bg-bg [&::-webkit-details-marker]:hidden">
                    <Download className="size-4" aria-hidden="true" />현재 목록 내보내기
                    <span className="ml-auto text-xs tabular-nums text-muted">{count}곳</span>
                    <ChevronDown className="size-4 text-muted group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="flex flex-wrap gap-1.5 py-1">
                    {exportFormats.map(([format, label]) => <button type="button" key={format}
                        disabled={unavailable} className={actionClass} onClick={() => onExport(format)}>{label}</button>)}
                </div>
            </details>
        </div>
    </div>;
}
