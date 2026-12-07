import { useEffect, useState } from 'react';
import { fetchTripCatalogPlaces } from '../lib/tripCatalog';
import type { CatalogPlace } from '../lib/placeCatalog';
import { listSavedPlaces, updateSavedPlace } from '../lib/savedPlaces';

const EMPTY_PLACES: CatalogPlace[] = [];

export function useSavedPlaces(memberId?: string, includeDetails = false) {
    const [bookmarks, setBookmarks] = useState<{ owner: string; ids: string[] }>();
    const [saving, setSaving] = useState(false);
    const [failedOwner, setFailedOwner] = useState<string>();
    const [reload, setReload] = useState(0);
    const saved = bookmarks?.owner === memberId ? bookmarks?.ids ?? [] : [];
    const detailKey = includeDetails && memberId && saved.length ? JSON.stringify([memberId, saved, reload]) : '';
    const [details, setDetails] = useState<{ key: string; places: CatalogPlace[]; error?: boolean }>();
    useEffect(() => {
        if (!detailKey) return;
        let active = true;
        const [, ids] = JSON.parse(detailKey) as [string, string[]];
        void fetchTripCatalogPlaces([ids, []]).then(
            places => { if (active) setDetails({ key: detailKey, places }); },
            () => { if (active) setDetails({ key: detailKey, places: [], error: true }); },
        );
        return () => { active = false; };
    }, [detailKey]);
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
    return { saved, saving, toggle,
        savedDetails: details?.key === detailKey ? details.places : EMPTY_PLACES,
        savedLoading: Boolean(includeDetails && memberId && failedOwner !== memberId && (bookmarks?.owner !== memberId || (detailKey && detailKey !== details?.key))),
        savedError: Boolean(memberId && (failedOwner === memberId || (detailKey && detailKey === details?.key && details.error))), retry: () => setReload(value => value + 1) };
}
