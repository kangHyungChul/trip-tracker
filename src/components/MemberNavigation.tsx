import { Compass, MapPinned, UserRound, WalletCards } from 'lucide-react';
import { useHashRoute } from '../hooks/useHashRoute';
import { useMemberAccount } from '../hooks/useMemberAccount';
import { isAdminRole } from '../lib/memberRole';

export function MemberNavigationLinks({ onNavigate }: { onNavigate: () => void }) {
    const { user, role } = useMemberAccount();
    const route = useHashRoute();
    const links = [
        { href: '#/', label: '나의 여행', page: 'home', Icon: WalletCards },
        { href: '#/places', label: '장소 탐색', page: 'places', Icon: Compass },
        { href: '#/account', label: user ? '내 계정' : '로그인 · 회원가입', page: 'account', Icon: UserRound },
        ...(user && isAdminRole(role) ? [{ href: '#/admin', label: '장소 관리', page: 'admin', Icon: MapPinned }] : []),
    ];
    return <nav aria-label="주 메뉴" className="grid gap-0.5">
        {links.map(({ href, label, page, Icon }) => <a key={href} href={href} onClick={onNavigate}
            aria-current={route.page === page ? 'page' : undefined}
            className="flex min-h-10 items-center gap-2 rounded-md px-3 text-sm font-medium no-underline hover:bg-bg aria-[current=page]:bg-primary-soft aria-[current=page]:text-primary-ink">
            <Icon className="size-4 shrink-0" aria-hidden="true" />{label}
        </a>)}
    </nav>;
}
