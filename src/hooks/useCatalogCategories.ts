import { useEffect, useSyncExternalStore } from 'react';
import { fetchCatalogCategories } from '../lib/catalogCategoryApi';
import { memberAuthConfigured } from '../lib/memberAuth';
import { getCatalogCategories, publishCatalogCategories, subscribeCatalogCategories } from '../lib/placeCategories';

export const useCatalogCategories = () => useSyncExternalStore(subscribeCatalogCategories, getCatalogCategories);
export const reloadCatalogCategories = async () => publishCatalogCategories(await fetchCatalogCategories());

export function useLoadCatalogCategories() {
    useEffect(() => {
        if (!memberAuthConfigured) return;
        let active = true;
        void fetchCatalogCategories().then(categories => {
            if (active) publishCatalogCategories(categories);
        }).catch(() => {});
        return () => { active = false; };
    }, []);
}
