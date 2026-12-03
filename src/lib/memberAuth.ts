import type { SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY)?.trim();

export const memberAuthConfigured = Boolean(url && key && /^https?:\/\//i.test(url) && URL.canParse(url));
let client: Promise<SupabaseClient> | undefined;

// Credentials go only to the deployment's configured Auth project.
export function getMemberClient(): Promise<SupabaseClient> {
    if (!memberAuthConfigured || !url || !key) return Promise.reject(new Error('회원 인증 설정이 필요합니다.'));
    client ??= import('@supabase/supabase-js')
        .then(({ createClient }) => createClient(url, key, {
            auth: { storageKey: 'trip-tracker-member-session', flowType: 'pkce', detectSessionInUrl: true },
        }))
        .catch(error => {
            client = undefined;
            throw error;
        });
    return client;
}

