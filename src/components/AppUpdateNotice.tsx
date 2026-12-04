import { useEffect, useState } from 'react';

declare const __TRIP_TRACKER_BUILD__: string;
const CHECK_INTERVAL_MS = 60_000;

export function AppUpdateNotice() {
    const [available, setAvailable] = useState(false);
    useEffect(() => {
        if (!import.meta.env.PROD || available) return;
        let active = true;
        let busy = false;
        const controller = new AbortController();
        async function check() {
            if (!active || busy || document.visibilityState !== 'visible') return;
            busy = true;
            try {
                const response = await fetch(import.meta.env.BASE_URL + 'app-version.json', { cache: 'no-store', signal: controller.signal });
                if (!response.ok) return;
                const data = await response.json() as { version?: unknown };
                if (active && typeof data.version === 'string' && data.version && data.version !== __TRIP_TRACKER_BUILD__) setAvailable(true);
            } catch {
                // An offline or interrupted check does not indicate an update.
            } finally {
                busy = false;
            }
        }
        const refresh = () => void check();
        refresh();
        const timer = window.setInterval(refresh, CHECK_INTERVAL_MS);
        document.addEventListener('visibilitychange', refresh);
        window.addEventListener('online', refresh);
        return () => {
            active = false;
            controller.abort();
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', refresh);
            window.removeEventListener('online', refresh);
        };
    }, [available]);

    if (!available) return null;
    return <aside role="status" className="fixed inset-x-2 top-2 z-50 mx-auto flex max-w-md flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-paper p-3 text-sm shadow-pop">
        <p>새 버전이 있습니다. 입력 중인 내용을 저장한 뒤 새로고침해 주세요.</p>
        <button type="button" className="btn btn-primary min-h-10" onClick={() => window.location.reload()}>새로고침</button>
    </aside>;
}
