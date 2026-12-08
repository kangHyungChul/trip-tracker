import { useMemberAccount } from '../hooks/useMemberAccount';
import { useState, type FormEvent } from 'react';
import { CatalogAdmin } from '../components/CatalogAdmin';
import type { User } from '@supabase/supabase-js';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { AppHeader } from '../components/AppHeader';
import { getMemberClient, memberAuthConfigured, signupRedirectUrl } from '../lib/memberAuth';
import { isAdminRole, memberRoleLabels } from '../lib/memberRole';

export function MemberPage({ admin }: { admin: boolean }) {
    const { user, sessionError, role } = useMemberAccount();
    const [actionError, setError] = useState('');
    const error = actionError || sessionError;
    const [busy, setBusy] = useState(false);
    const [join, setJoin] = useState(false);
    const [notice, setNotice] = useState('');
    const signup = join && !admin;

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
                const { data, error } = await client.auth.signUp({
                    email, password, options: { emailRedirectTo: signupRedirectUrl() },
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
        <div className={admin && user && isAdminRole(role) ? "max-md:flex max-md:h-dvh max-md:flex-col max-md:overflow-hidden" : undefined}>
            <AppHeader />
            {admin && user ? <AccountDetails key={user.id} user={user} admin busy={busy} onSignOut={signOut} error={error} /> : (
            <main className="mx-auto w-full max-w-md px-5 py-12 max-phone:py-6">
                <section className="rounded-2xl border border-line bg-paper p-8 max-phone:border-0 max-phone:bg-transparent max-phone:p-0">
                    <h1 className="mb-1 text-2xl font-bold">{admin ? '장소 관리' : signup ? '회원가입' : user ? '내 계정' : '로그인'}</h1>
                    {user === null && <p className="mb-6 text-sm text-muted">{admin ? '관리자 계정으로 로그인하세요.' : signup ? '이메일 인증을 마치면 여행을 저장하고 다른 사람과 함께 편집할 수 있습니다.' : '여행은 계정에 저장되어 휴대폰과 PC에서 이어서 볼 수 있습니다.'}</p>}
                    {!memberAuthConfigured && <p role="alert">회원 인증 설정이 필요합니다.</p>}
                    {error && <p role="alert" className="mb-4 text-sm text-danger">{error}</p>}
                    {notice && !user && <p role="status" className="mb-4 text-sm">{notice}</p>}
                    {memberAuthConfigured && user === undefined && !error && <LoadingSkeleton label="로그인 상태 확인 중" shape="form" count={2} />}
                    {user === null && (
                        <form key={signup ? 'signup' : 'login'} onSubmit={submitAccount} className="grid gap-4">
                            <label className="grid gap-1.5 text-sm font-medium">이메일
                                <input className="w-full" name="email" type="email" autoComplete="username" required />
                            </label>
                            <label className="grid gap-1.5 text-sm font-medium">비밀번호
                                <input className="w-full" name="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 6 : undefined} required />
                            </label>
                            {signup && <label className="grid gap-1.5 text-sm font-medium">비밀번호 확인
                                <input className="w-full" name="passwordConfirm" type="password" autoComplete="new-password" required />
                            </label>}
                            <button type="submit" className="btn btn-primary btn-lg mt-2" disabled={busy}>{busy ? '처리 중…' : signup ? '가입하기' : '로그인'}</button>
                            {admin ? <a href="#/account" className="btn btn-outline">사용자 계정으로 이동</a> :
                                <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => {
                                    setJoin(!signup);
                                    setNotice('');
                                    setError('');
                                }}>{signup ? '이미 계정이 있어요' : '처음이라면 회원가입'}</button>}
                        </form>
                    )}
                    {user && (
                        <AccountDetails key={user.id} user={user} admin={admin} busy={busy} onSignOut={signOut} />
                    )}
                </section>
            </main>
            )}
        </div>
    );
}

function AccountDetails({ user, admin, busy, onSignOut, error }: {
    user: User;
    admin: boolean;
    busy: boolean;
    onSignOut: () => void;
    error?: string;
}) {
    const { role } = useMemberAccount();

    if (admin && isAdminRole(role)) {
        return (
            <main className="mx-auto w-full max-w-[1680px] max-md:flex max-md:min-h-0 max-md:flex-1 max-md:flex-col md:px-7 md:py-6 lg:px-9">
                <header className="mb-3 flex shrink-0 flex-wrap items-end justify-between gap-2 px-3 pt-3 md:mb-5 md:gap-4 md:px-0 md:pt-0">
                    <div>
                        <h1 className="text-xl font-bold md:text-3xl">장소 관리</h1>
                        {user.email && <p className="mt-1 hidden break-all text-sm text-muted md:block">{user.email}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <a className="btn btn-outline" href="#/places">사용자 화면에서 보기</a>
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
            {role === 'member' && (admin ? <p role="alert">관리자 권한이 필요한 화면입니다.</p> : <span className="w-fit rounded-md bg-sunken px-2 py-0.5 text-xs font-semibold">일반 회원</span>)}
            {isAdminRole(role) && <span className="w-fit rounded-md bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary-ink">{memberRoleLabels[role]}</span>}
            <div className="flex flex-wrap gap-2">
                {isAdminRole(role) && !admin && <a className="btn btn-primary" href="#/admin">장소 관리</a>}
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

