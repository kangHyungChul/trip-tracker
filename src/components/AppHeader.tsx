// 모든 화면 공통 상단 바: TRIP TRACKER 로고(첫 화면 링크) + 오른쪽 버튼 영역.

import type { ReactNode } from 'react';
import { ChevronDown, UserRound } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { useHashRoute } from '../hooks/useHashRoute';
import { Dropdown } from './Dropdown';
import { MemberNavigationLinks } from './MemberNavigation';
import { useMemberAccount } from '../hooks/useMemberAccount';

export function AppHeader({ children }: { children?: ReactNode }) {
    const { user } = useMemberAccount();
    const route = useHashRoute();
    // 탭처럼 헤더 높이를 꽉 채우고, 현재 화면은 헤더 아래 경계선 위에 곧은 2px 막대로 표시합니다.
    const navClass = 'relative inline-flex items-center px-3 text-sm font-semibold whitespace-nowrap text-muted no-underline hover:text-ink focus-visible:-outline-offset-2'
        + ' after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:bg-transparent hover:after:bg-line-strong'
        + ' aria-[current=page]:text-ink aria-[current=page]:after:bg-primary';
    return (
        <header className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-line bg-paper px-6 max-phone:h-14 max-phone:px-3">
            {/* #/ : 여행 목록(첫 화면)으로 이동 */}
            <a href="#/" aria-label="TRIP TRACKER 여행 목록" className="flex min-w-0 items-center gap-2 text-base font-bold no-underline">
                <BrandMark className="size-8 shrink-0" />
                <span className="truncate tracking-tight max-[370px]:hidden">Trip Tracker</span>
            </a>
            <nav aria-label="주요 화면" className="hidden flex-1 items-stretch gap-1 self-stretch pl-3 print:hidden lg:flex">
                <a href="#/" aria-current={route.page === 'home' || route.page === 'trip' ? 'page' : undefined} className={navClass}>나의 여행</a>
                <a href="#/places" aria-current={route.page === 'places' ? 'page' : undefined} className={navClass}>장소 탐색</a>
            </nav>
            <div className="flex shrink-0 items-center gap-1 print:hidden sm:gap-2">
                {children}
                <Dropdown label="회원 메뉴" className="relative z-30" triggerClassName="btn btn-outline gap-1.5 px-3"
                    panelClassName="mt-2 w-56 rounded-xl border border-line bg-paper p-1.5 shadow-pop"
                    trigger={<><UserRound className="size-4" aria-hidden="true" /><span className="max-phone:hidden">{user ? '내 계정' : '메뉴'}</span><ChevronDown className="size-3.5" aria-hidden="true" /></>}>
                    {close => <>
                        {user?.email && <p title={user.email} className="truncate border-b border-line px-3 py-2 text-xs text-muted">{user.email}</p>}
                        <MemberNavigationLinks onNavigate={close} />
                    </>}
                </Dropdown>
            </div>
        </header>
    );
}

/** 헤더 오른쪽 작은 버튼 공통 스타일 */
export const headerButton = 'btn btn-outline shrink-0';
export const headerIconButton = 'icon-btn border border-line-strong bg-paper text-ink';
