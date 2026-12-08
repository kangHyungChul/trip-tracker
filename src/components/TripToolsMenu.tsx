// 여행 화면의 "여행 도구" 메뉴. PC 상단 바와 휴대폰 상단 바가 같은 항목을 씁니다.
// 휴대폰은 공간이 좁아 '여행 공유'와 주 메뉴(나의 여행·장소 탐색 등)도 이 메뉴 안에 넣습니다.

import { Cloud, Ellipsis, List, MapPinPlus, Pencil, Users, type LucideIcon } from 'lucide-react';
import { Dropdown } from './Dropdown';
import { MemberNavigationLinks } from './MemberNavigation';

const ITEM = 'flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium hover:bg-sunken';

export function TripToolsMenu({ variant, triggerClassName, editable, owner, onShare, onEditInfo, onOverview, onStorage, onExport, onReportPlace }: {
    variant: 'desktop' | 'phone';
    triggerClassName: string;
    editable: boolean;
    owner: boolean;
    onShare: () => void;
    onEditInfo: () => void;
    onOverview: () => void;
    onStorage: () => void;
    onExport: () => void;
    onReportPlace?: () => void;
}) {
    const phone = variant === 'phone';
    const items: [string, LucideIcon, () => void][] = [
        ...(phone && owner ? [['여행 공유', Users, onShare] as [string, LucideIcon, () => void]] : []),
        ['여행 전체 보기', List, onOverview],
        ...(onReportPlace ? [['신규 장소 제보', MapPinPlus, onReportPlace]] as [string, LucideIcon, () => void][] : []),
        ...(editable ? [['여행 편집', Pencil, onEditInfo]] as [string, LucideIcon, () => void][] : []),
        editable ? ['저장·백업', Cloud, onStorage] : ['백업 내려받기', Cloud, onExport],
    ];
    return (
        <Dropdown label={phone ? '여행 도구 및 회원 메뉴' : '여행 도구'} className="relative z-30 shrink-0" triggerClassName={triggerClassName}
            panelClassName={`${phone ? 'mt-1 min-w-52' : 'mt-2 w-52'} grid rounded-xl border border-line bg-paper p-1.5 shadow-pop`} trigger={<Ellipsis className="size-5" />}>
            {close => <>
                {items.map(([label, Icon, action]) => (
                    <button key={label} type="button" className={ITEM} onClick={() => { close(); action(); }}>
                        <Icon className="size-4 text-muted" />{label}
                    </button>
                ))}
                {phone && <div className="mt-1 border-t border-line pt-1"><MemberNavigationLinks onNavigate={close} /></div>}
            </>}
        </Dropdown>
    );
}
