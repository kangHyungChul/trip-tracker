// 모든 화면 공통 상단 바: TRIP TRACKER 로고(첫 화면 링크) + 오른쪽 버튼 영역.

import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronDown, Route, UserRound } from 'lucide-react';
import { MemberNavigationLinks } from './MemberNavigation';
import { useMemberAccount } from '../hooks/useMemberAccount';

export function AppHeader({ children }: { children?: ReactNode }) {
    const menu = useRef<HTMLDetailsElement>(null);
    const { user } = useMemberAccount();
    useEffect(() => {
        function closeOutside(event: PointerEvent) {
            const details = menu.current;
            if (details?.open && event.target instanceof Node && !details.contains(event.target)) details.open = false;
        }
        document.addEventListener('pointerdown', closeOutside);
        return () => document.removeEventListener('pointerdown', closeOutside);
    }, []);
    return (
        <header className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-line bg-paper px-6 max-phone:h-14 max-phone:px-2.5">
            {/* #/ : 여행 목록(첫 화면)으로 이동 */}
            <a href="#/" aria-label="TRIP TRACKER 여행 목록" className="flex min-w-0 items-center gap-2.5 text-[17px] leading-[1.3] font-semibold no-underline max-phone:text-[14px]">
                {/* 로고: 초록 원 안의 비행기 SVG 아이콘 (크기는 글자 크기 text-[20px]/[17px] 기준 .icon 비율) */}
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-green text-paper">
                    <Route className="size-5" />
                </span>
                <span className="truncate tracking-[-0.04em] max-[370px]:hidden">Trip tracker</span>
            </a>
            <nav aria-label="주요 화면" className="hidden flex-1 items-center gap-1 pl-2 print:hidden lg:flex">
                <a href="#/" className="btn btn-text min-h-11 whitespace-nowrap">나의 여행</a>
                <a href="#/places" className="btn btn-text min-h-11 whitespace-nowrap">장소 탐색</a>
            </nav>
            <div className="flex shrink-0 items-center gap-1 print:hidden sm:gap-2">
                {children}
                <details ref={menu} className="relative z-30" onKeyDown={event => { if (event.key === 'Escape' && menu.current?.open) { menu.current.open = false; menu.current.querySelector('summary')?.focus(); } }}>
                    <summary aria-label="회원 메뉴" className="btn btn-outline flex min-h-11 cursor-pointer list-none gap-1.5 px-2.5 [&::-webkit-details-marker]:hidden">
                        <UserRound className="size-4" aria-hidden="true" /><span className="max-phone:hidden">{user ? '내 계정' : '메뉴'}</span><ChevronDown className="size-3.5" aria-hidden="true" />
                    </summary>
                    <div className="absolute top-full right-0 mt-2 w-56 rounded-xl border border-line bg-paper p-1.5 shadow-card">
                        {user?.email && <p title={user.email} className="truncate border-b border-line px-3 py-2 text-xs text-muted">{user.email}</p>}
                        <MemberNavigationLinks onNavigate={() => { if (menu.current) menu.current.open = false; }} />
                    </div>
                </details>
            </div>
        </header>
    );
}

/** 헤더 오른쪽 작은 버튼 공통 스타일 */
export const headerButton = 'btn btn-soft h-10 shrink-0 text-[14px] leading-none max-phone:h-9 max-phone:px-2.5 max-phone:py-2 max-phone:text-[11px]';
export const headerIconButton = `${headerButton} w-10 px-0 max-phone:w-9 max-phone:px-0`;
