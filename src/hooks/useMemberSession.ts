import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { getMemberClient, memberAuthConfigured } from '../lib/memberAuth';

export function useMemberSession(prepareAccount?: (id: string | undefined) => boolean) {
    const [user, setUser] = useState<User | null>();
    const [sessionError, setSessionError] = useState('');
    useEffect(() => {
        if (!memberAuthConfigured) return;
        let active = true;
        let unsubscribe: (() => void) | undefined;
        void getMemberClient().then(client => {
            if (!active) return;
            const { data } = client.auth.onAuthStateChange((_event, session) => {
                if (active) setUser(prepareAccount && !prepareAccount(session?.user.id) ? null : session?.user ?? null);
            });
            unsubscribe = () => data.subscription.unsubscribe();
        }).catch(() => {
            if (active) setSessionError('인증 서비스에 연결하지 못했습니다. 다시 시도해 주세요.');
        });
        return () => { active = false; unsubscribe?.(); };
    }, [prepareAccount]);
    return { user, sessionError };
}
