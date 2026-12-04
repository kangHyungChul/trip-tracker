import { useCallback, useSyncExternalStore } from 'react';
import { onSyncEvent } from '../lib/sync';
import { tripPermission } from '../lib/tripStore';

export function useTripPermission(id: string) {
    const subscribe = useCallback((update: () => void) => {
        const unsubscribe = onSyncEvent(event => { if (event.id === id) update(); });
        window.addEventListener('storage', update);
        return () => { unsubscribe(); window.removeEventListener('storage', update); };
    }, [id]);
    return useSyncExternalStore(subscribe, () => tripPermission(id));
}
