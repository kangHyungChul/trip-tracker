import { useEffect, useState, type FormEvent } from 'react';
import { CatalogAdmin } from '../components/CatalogAdmin';
import type { User } from '@supabase/supabase-js';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { AppHeader } from '../components/AppHeader';
import { getMemberClient, memberAuthConfigured } from '../lib/memberAuth';

export function MemberPage({ admin }: { admin: boolean }) {
    const [user, setUser] = useState<User | null>();
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [join, setJoin] = useState(false);
    const [notice, setNotice] = useState('');
    const signup = join && !admin;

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

    async function submitAccount(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const email = String(form.get('email')).trim();
        const password = String(form.get('password'));
        setError('');
        setNotice('');
        if (signup && password !== form.get('passwordConfirm')) {
            setError('비밀번호와 비밀번호 확인이 일치하지 않습니다.');
            return;
        }
        setBusy(true);
        try {
            const client = await getMemberClient();
            if (signup) {
                const redirect = new URL(window.location.pathname, window.location.origin);
                const { data, error } = await client.auth.signUp({
                    email, password, options: { emailRedirectTo: redirect.href },
                });
                if (error) {
                    const messages: Record<string, string> = {
                        signup_disabled: '현재 회원가입을 사용할 수 없습니다.',
                        weak_password: '비밀번호 보안 조건을 충족하지 못했습니다. 더 강한 비밀번호를 입력해 주세요.',
                        over_email_send_rate_limit: '요청이 많습니다. 잠시 후 다시 시도해 주세요.',
                        email_address_not_authorized: '이 이메일로 확인 메일을 보낼 수 없습니다.',
                    };
                    if (error.code !== 'user_already_exists') {
                        setError(messages[error.code ?? ''] ?? '회원가입 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.');
                        return;
                    }
                }
                setJoin(false);
                if (!data.session) setNotice('가입 요청을 접수했습니다. 확인 메일을 받은 경우 링크를 연 뒤 로그인하세요. 이미 가입했다면 바로 로그인할 수 있습니다.');
                return;
            }
            const { error } = await client.auth.signInWithPassword({ email, password });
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
                <a href="#/" className="btn btn-soft">여행 목록</a>
            </AppHeader>
            {admin && user ? <AccountDetails key={user.id} user={user} admin busy={busy} onSignOut={signOut} error={error} /> : (
            <main className="mx-auto w-full max-w-xl px-5 py-12 max-phone:py-7">
                <section className="rounded-2xl border border-line bg-paper p-7 max-phone:p-5">
                    <h1 className="mb-6 text-2xl font-semibold">{admin ? '장소 관리' : signup ? '회원가입' : '내 계정'}</h1>
                    {!memberAuthConfigured && <p role="alert">회원 인증 설정이 필요합니다.</p>}
                    {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
                    {notice && !user && <p role="status" className="mb-4 text-sm">{notice}</p>}
                    {memberAuthConfigured && user === undefined && !error && <LoadingSkeleton label="로그인 상태 확인 중" shape="form" count={2} />}
                    {user === null && (
                        <form key={signup ? 'signup' : 'login'} onSubmit={submitAccount} className="grid gap-4">
                            <label className="grid gap-1 text-sm">이메일
                                <input className="w-full rounded-lg border border-line px-3 py-2" name="email" type="email" autoComplete="username" required />
                            </label>
                            <label className="grid gap-1 text-sm">비밀번호
                                <input className="w-full rounded-lg border border-line px-3 py-2" name="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 6 : undefined} required />
                            </label>
                            {signup && <label className="grid gap-1 text-sm">비밀번호 확인
                                <input className="w-full rounded-lg border border-line px-3 py-2" name="passwordConfirm" type="password" autoComplete="new-password" required />
                            </label>}
                            <button type="submit" className="btn btn-primary mt-2" disabled={busy}>{busy ? '처리 중…' : signup ? '가입하기' : '로그인'}</button>
                            {admin ? <a href="#/account" className="btn btn-outline">사용자 계정으로 이동</a> :
                                <button type="button" className="btn btn-outline" disabled={busy} onClick={() => {
                                    setJoin(!signup);
                                    setNotice('');
                                    setError('');
                                }}>{signup ? '로그인으로 돌아가기' : '회원가입'}</button>}
                        </form>
                    )}
                    {user && (
                        <AccountDetails key={user.id} user={user} admin={admin} busy={busy} onSignOut={signOut} />
                    )}
                </section>
            </main>
            )}
        </>
    );
}

function AccountDetails({ user, admin, busy, onSignOut, error }: {
    user: User;
    admin: boolean;
    busy: boolean;
    onSignOut: () => void;
    error?: string;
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

    if (admin && role === 'admin') {
        return (
            <main className="mx-auto w-full max-w-[1680px] px-4 py-6 sm:px-7 lg:px-9">
                <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">장소 관리</h1>
                        {user.email && <p className="mt-1 break-all text-sm text-muted">{user.email}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <a className="btn btn-outline" href="#/places">사용자 화면 ↗</a>
                        <button type="button" className="btn btn-outline" disabled={busy} onClick={onSignOut}>로그아웃</button>
                    </div>
                </header>
                {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
                <CatalogAdmin />
            </main>
        );
    }

    const details = (
        <div className="grid gap-4">
            <p className="break-all text-sm text-muted">{user.email}</p>
            {role === 'loading' && <LoadingSkeleton label="회원 권한 확인 중" count={1} />}
            {role === 'error' && <p role="alert">회원 권한을 확인하지 못했습니다. 새로고침해 주세요.</p>}
            {role === 'member' && (admin ? <p role="alert">관리자 권한이 필요한 화면입니다.</p> : <p>일반 회원</p>)}
            {role === 'admin' && <p>관리자</p>}
            <div className="flex flex-wrap gap-2">
                {role === 'admin' && !admin && <a className="btn btn-primary" href="#/admin">장소 어드민</a>}
                {admin && <a className="btn btn-outline" href="#/account">내 계정</a>}
                <button type="button" className="btn btn-outline" disabled={busy} onClick={onSignOut}>로그아웃</button>
            </div>
        </div>
    );

    return admin ? (
        <main className="mx-auto w-full max-w-xl px-5 py-12">
            <section className="rounded-2xl border border-line bg-paper p-6">
                <h1 className="mb-4 text-2xl font-semibold">장소 관리</h1>
                {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
                {details}
            </section>
        </main>
    ) : details;
}

