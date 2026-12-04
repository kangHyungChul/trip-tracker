import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { CATALOG_REGIONS, type Region } from '../lib/catalogRegions';
import { memberAuthConfigured } from '../lib/memberAuth';
import { fetchCatalogRegions } from '../lib/catalogRegionApi';

const CatalogRegionsContext = createContext<{ regions: readonly Region[]; reload: () => Promise<void> }>({
    regions: CATALOG_REGIONS, reload: async () => {},
});

export function CatalogRegionsProvider({ children }: { children: ReactNode }) {
    const [regions, setRegions] = useState<readonly Region[]>(CATALOG_REGIONS);
    useEffect(() => {
        if (!memberAuthConfigured) return;
        let active = true;
        void fetchCatalogRegions().then(rows => { if (active) setRegions(rows); }).catch(() => {});
        return () => { active = false; };
    }, []);
    async function reload() {
        setRegions(await fetchCatalogRegions());
    }
    return <CatalogRegionsContext.Provider value={{ regions, reload }}>{children}</CatalogRegionsContext.Provider>;
}

export const useCatalogRegions = () => useContext(CatalogRegionsContext);
