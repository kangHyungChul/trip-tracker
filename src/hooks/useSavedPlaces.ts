import { useEffect, useState } from 'react';
import { listSavedPlaces, updateSavedPlace } from '../lib/savedPlaces';

export function useSavedPlaces(memberId?: string) {
    const [bookmarks, setBookmarks] = useState<{ owner: string; ids: string[] }>();
    const [saving, setSaving] = useState(false);
    const [failedOwner, setFailedOwner] = useState<string>();
    const [reload, setReload] = useState(0);
    const saved = bookmarks?.owner === memberId ? bookmarks?.ids ?? [] : [];
    useEffect(() => {
        if (!memberId) return;
        let active = true;
        void listSavedPlaces().then(ids => {
            if (!active) return;
            setFailedOwner(undefined);
            setBookmarks(current => current?.owner === memberId && reload === 0 ? current : { owner: memberId, ids });
        }).catch(() => { if (active) setFailedOwner(memberId); });
        return () => { active = false; };
    }, [memberId, reload]);
    async function toggle(placeId: string) {
        if (!memberId) return;
        setSaving(true);
        try {
            const base = bookmarks?.owner === memberId ? bookmarks.ids : await listSavedPlaces();
            const exists = base.includes(placeId);
            await updateSavedPlace(placeId, !exists);
            setBookmarks(current => {
                const ids = current?.owner === memberId ? current.ids : base;
                return { owner: memberId, ids: exists ? ids.filter(id => id !== placeId) : [...new Set([...ids, placeId])] };
            });
        } finally {
            setSaving(false);
        }
    }
    return { saved, saving, toggle, savedError: Boolean(memberId && failedOwner === memberId), retry: () => setReload(value => value + 1) };
}
