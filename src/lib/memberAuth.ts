import type { SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY)?.trim();

const publicAppUrl = 'https://trip-tracker-chi.vercel.app/';

export function signupRedirectUrl(): string {
    const configured = import.meta.env.VITE_PUBLIC_APP_URL?.trim();
    const candidate = configured && URL.canParse(configured) ? new URL(configured) : new URL(publicAppUrl);
    return candidate.protocol === 'https:' && !candidate.username && !candidate.password
        && !['localhost', '127.0.0.1', '[::1]'].includes(candidate.hostname) ? new URL('/', candidate.origin).href : publicAppUrl;
}

export const memberProjectUrl = url ?? '';
export const memberAuthConfigured = Boolean(url && key && /^https?:\/\//i.test(url) && URL.canParse(url));
let client: Promise<SupabaseClient> | undefined;
let dataClient: { token: string; client: Promise<SupabaseClient> } | undefined;

// Pin each request to the account that owns its local trip cache.
export function getMemberDataClient(token: string): Promise<SupabaseClient> {
    if (!url || !key) return Promise.reject(new Error('회원 인증 설정이 필요합니다.'));
    if (dataClient?.token !== token) {
        dataClient = { token, client: import('@supabase/supabase-js').then(({ createClient }) =>
            createClient(url, key, { accessToken: async () => token })) };
    }
    return dataClient.client;
}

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

