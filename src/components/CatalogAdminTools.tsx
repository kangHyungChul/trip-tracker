import { Archive, ClipboardList, Download, LocateFixed, GitMerge, History, MapPin, MessageSquare, Pencil, Upload, Users, ChevronDown, ChevronRight } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Modal, ModalHead } from './Modal';

type Action = 'dashboard' | 'members' | 'reports' | 'history' | 'bulk' | 'merge' | 'regions'
    | 'trash' | 'import' | 'trip-json' | 'backup' | 'excel' | 'correction';
type Item = { action: Action; label: string; icon: LucideIcon; disabled?: boolean };

export function CatalogAdminTools({ open, onClose, onAction, visibleCount, total, trashCount, busy }: {
    open: boolean;
    onClose: () => void;
    onAction: (action: Action) => void;
    visibleCount: number;
    total: number;
    trashCount: number;
    busy: boolean;
}) {
    const unavailable = busy || visibleCount === 0;
    const groups: { title: string; items: Item[] }[] = [
        { title: '운영', items: [
            { action: 'dashboard', label: '작업 현황과 데이터 점검', icon: ClipboardList },
            { action: 'reports', label: '장소 오류 제보함', icon: MessageSquare },
            { action: 'history', label: '작업 이력', icon: History },
            { action: 'members', label: '회원 및 권한 관리', icon: Users },
        ] },
        { title: '장소 정리', items: [
            { action: 'bulk', label: '선택 장소 일괄 편집', icon: Pencil, disabled: unavailable },
            { action: 'merge', label: '중복 장소 병합', icon: GitMerge, disabled: busy || total < 2 },
            { action: 'regions', label: '지역 관리', icon: MapPin },
            { action: 'trash', label: `장소 휴지통 (${trashCount})`, icon: Archive, disabled: busy },
        ] },
    ];
    return <Modal open={open} onClose={onClose} labelledBy="catalog-tools">
        <div className="sticky top-0 z-10 bg-paper">
            <ModalHead id="catalog-tools" title="장소 관리 도구" onClose={onClose} />
        </div>
        <div className="grid gap-x-8 gap-y-5 px-4 py-5 sm:grid-cols-2 sm:px-6">
            {groups.map(group => <section key={group.title} aria-label={group.title}>
                <h3 className="border-b border-line pb-2 text-sm font-semibold text-muted">{group.title}</h3>
                <ul>
                    {group.items.map(item => <li key={item.action}><ToolRow item={item} onAction={onAction} /></li>)}
                </ul>
            </section>)}
            <section aria-label="데이터" className="sm:col-span-2">
                <h3 className="border-b border-line pb-2 text-sm font-semibold text-muted">데이터</h3>
                <div className="grid gap-x-8 sm:grid-cols-2">
                    <ToolRow item={{ action: 'import', label: 'JSON 가져오기 및 변경 검토', icon: Upload, disabled: busy }} onAction={onAction} />
                    <ToolRow item={{ action: 'correction', label: '현재 목록 좌표 일괄 보정', icon: LocateFixed, disabled: unavailable }} onAction={onAction} />
                    <details className="group mt-1 border-t border-line sm:col-span-2">
                        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-lg px-2.5 text-sm font-medium hover:bg-bg [&::-webkit-details-marker]:hidden">
                            <Download className="size-4 shrink-0 text-muted" aria-hidden="true" />
                            <span className="flex-1">현재 목록 내보내기</span>
                            <span className="text-xs tabular-nums text-muted">{visibleCount}곳</span>
                            <ChevronDown className="size-4 shrink-0 text-muted motion-safe:transition-transform group-open:rotate-180" aria-hidden="true" />
                        </summary>
                        <div className="grid grid-cols-1 gap-1.5 px-3 pb-3 min-[360px]:grid-cols-3">
                            {([
                                ['trip-json', '여행용 JSON'], ['backup', '관리자 장소 백업'], ['excel', 'Excel'],
                            ] as const).map(([action, label]) => <button type="button" key={action} className="btn btn-outline min-w-0 px-2 text-xs"
                                disabled={unavailable} onClick={() => onAction(action)}>{label}</button>)}
                        </div>
                    </details>
                </div>
            </section>
        </div>
    </Modal>;
}

function ToolRow({ item: { label, icon: Icon, action, disabled }, onAction }: { item: Item; onAction: (action: Action) => void }) {
    const primary = action === 'dashboard';
    return <button type="button" disabled={disabled} onClick={() => onAction(action)}
        className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm disabled:opacity-45 ${primary ? 'bg-primary-soft font-semibold text-primary-ink hover:bg-primary-soft/70' : 'font-medium enabled:hover:bg-bg'}`}>
        <Icon className={`size-4 shrink-0 ${primary ? 'text-primary-ink' : 'text-muted'}`} aria-hidden="true" />
        <span className="min-w-0 flex-1">{label}</span>
        <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
    </button>;
}
