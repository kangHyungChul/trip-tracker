import { useEffect, useState, type FormEvent } from 'react';
import { CatalogAdmin } from '../components/CatalogAdmin';
import type { User } from '@supabase/supabase-js';
import { AppHeader } from '../components/AppHeader';
import { getMemberClient, memberAuthConfigured } from '../lib/memberAuth';

export function MemberPage({ admin }: { admin: boolean }) {
    const [user, setUser] = useState<User | null>();
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!memberAuthConfigured) return;
        let active = true;
        let unsubscribe: (() => void) | undefined;
        void getMemberClient().then(client => {
            if (!active) return;
            const { data } = client.auth.onAuthStateChange((_event, session) => {
                setUser(session?.user ?? null);
            });
            unsubscribe = () => data.subscription.unsubscribe();
        }).catch(() => {
            if (active) setError('인증 서비스에 연결하지 못했습니다. 다시 시도해 주세요.');
        });
        return () => {
            active = false;
            unsubscribe?.();
        };
    }, []);

    async function signIn(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setError('');
        setBusy(true);
        try {
            const client = await getMemberClient();
            const { error } = await client.auth.signInWithPassword({
                email: String(form.get('email')).trim(),
                password: String(form.get('password')),
            });
            if (error) setError(error.code === 'email_not_confirmed'
                ? '가입 이메일을 먼저 확인해 주세요.'
                : '로그인에 실패했습니다. 이메일과 비밀번호를 확인해 주세요.');
        } catch {
            setError('인증 서비스에 연결하지 못했습니다. 다시 시도해 주세요.');
        } finally {
            setBusy(false);
        }
    }

    async function signOut() {
        setError('');
        setBusy(true);
        try {
            const client = await getMemberClient();
            const { error } = await client.auth.signOut({ scope: 'local' });
            if (error) setError('로그아웃하지 못했습니다. 다시 시도해 주세요.');
        } catch {
            setError('로그아웃하지 못했습니다. 다시 시도해 주세요.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <>
            <AppHeader>
                <a href="#/" className="btn btn-ghost h-10 text-[14px] max-phone:h-9 max-phone:text-[12px]">여행 목록</a>
            </AppHeader>
            <main className="mx-auto w-full max-w-xl px-5 py-12 max-phone:py-7">
                <section className="rounded-2xl border border-line bg-paper p-7 max-phone:p-5">
                    <h1 className="mb-6 text-2xl font-semibold">{admin ? '장소 관리' : '내 계정'}</h1>
                    {!memberAuthConfigured && <p role="alert">회원 인증 설정이 필요합니다.</p>}
                    {error && <p role="alert" className="mb-4 text-sm">{error}</p>}
                    {memberAuthConfigured && user === undefined && !error && <p role="status">로그인 상태 확인 중…</p>}
                    {user === null && (
                        <form onSubmit={signIn} className="grid gap-4">
                            <label className="grid gap-1 text-sm">이메일
                                <input className="w-full rounded-lg border border-line px-3 py-2" name="email" type="email" autoComplete="username" required />
                            </label>
                            <label className="grid gap-1 text-sm">비밀번호
                                <input className="w-full rounded-lg border border-line px-3 py-2" name="password" type="password" autoComplete="current-password" required />
                            </label>
                            <button type="submit" className="btn btn-primary mt-2" disabled={busy}>{busy ? '로그인 중…' : '로그인'}</button>
                        </form>
                    )}
                    {user && (
                        <AccountDetails key={user.id} user={user} admin={admin} busy={busy} onSignOut={signOut} />
                    )}
                </section>
            </main>
        </>
    );
}

function AccountDetails({ user, admin, busy, onSignOut }: {
    user: User;
    admin: boolean;
    busy: boolean;
    onSignOut: () => void;
}) {
    const [role, setRole] = useState<'loading' | 'member' | 'admin' | 'error'>('loading');

    useEffect(() => {
        let active = true;
        void getMemberClient().then(async client => {
            const { data, error } = await client.from('member_roles').select('role').eq('user_id', user.id).maybeSingle();
            if (active) setRole(error ? 'error' : data?.role === 'admin' ? 'admin' : 'member');
        }).catch(() => {
            if (active) setRole('error');
        });
        return () => { active = false; };
    }, [user.id]);

    return (
        <div className="grid gap-4">
            <p className="break-all text-sm text-muted">{user.email}</p>
            {role === 'loading' && <p role="status">회원 권한 확인 중…</p>}
            {role === 'error' && <p role="alert">회원 권한을 확인하지 못했습니다. 새로고침해 주세요.</p>}
            {role === 'member' && (admin ? <p role="alert">관리자 권한이 필요한 화면입니다.</p> : <p>일반 회원</p>)}
            {role === 'admin' && (admin ? <CatalogAdmin /> : <p>관리자</p>)}
            <div className="flex flex-wrap gap-2">
                {role === 'admin' && !admin && <a className="btn btn-primary" href="#/admin">장소 어드민</a>}
                {admin && <a className="btn btn-outline" href="#/account">내 계정</a>}
                <button type="button" className="btn btn-outline" disabled={busy} onClick={onSignOut}>로그아웃</button>
            </div>
        </div>
    );
}

