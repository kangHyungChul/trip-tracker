import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { getMemberClient } from '../lib/memberAuth';
import { setTripMemberId, tripMemberId } from '../lib/storage';
import { useMemberSession } from './useMemberSession';

type MemberRole = 'loading' | 'member' | 'admin' | 'error';
type MemberAccount = ReturnType<typeof useMemberSession> & { role: MemberRole };
const MemberAccountContext = createContext<MemberAccount>({ user: undefined, sessionError: '', role: 'loading' });

function prepareTripAccount(id: string | undefined) {
    if (tripMemberId() && tripMemberId() !== id) {
        window.location.reload();
        return false;
    }
    if (id) setTripMemberId(id);
    return true;
}

export function MemberAccountProvider({ children }: { children: ReactNode }) {
    const session = useMemberSession(prepareTripAccount);
    const userId = session.user?.id;
    const [checked, setChecked] = useState<{ id: string; role: MemberRole }>();
    useEffect(() => {
        if (!userId) return;
        let active = true;
        void getMemberClient().then(async client => {
            const { data, error } = await client.from('member_roles').select('role').eq('user_id', userId).maybeSingle();
            if (active) setChecked({ id: userId, role: error ? 'error' : data?.role === 'admin' ? 'admin' : 'member' });
        }).catch(() => {
            if (active) setChecked({ id: userId, role: 'error' });
        });
        return () => { active = false; };
    }, [userId]);
    return <MemberAccountContext.Provider value={{ ...session, role: checked && checked.id === userId ? checked.role : 'loading' }}>{children}</MemberAccountContext.Provider>;
}

export const useMemberAccount = () => useContext(MemberAccountContext);
