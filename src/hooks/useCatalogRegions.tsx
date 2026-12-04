import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { CATALOG_REGIONS, catalogRegionsFromRows, type CatalogRegionRow, type Region } from '../lib/catalogRegions';
import { getMemberClient, memberAuthConfigured } from '../lib/memberAuth';

const CatalogRegionsContext = createContext<{ regions: readonly Region[]; reload: () => Promise<void> }>({
    regions: CATALOG_REGIONS, reload: async () => {},
});

async function fetchRegions() {
    const client = await getMemberClient();
    const { data, error } = await client.from('catalog_regions').select('id,parent_id,label').order('label').returns<CatalogRegionRow[]>();
    if (error) throw error;
    return catalogRegionsFromRows(data ?? []);
}

export function CatalogRegionsProvider({ children }: { children: ReactNode }) {
    const [regions, setRegions] = useState<readonly Region[]>(CATALOG_REGIONS);
    useEffect(() => {
        if (!memberAuthConfigured) return;
        let active = true;
        void fetchRegions().then(rows => { if (active) setRegions(rows); }).catch(() => {});
        return () => { active = false; };
    }, []);
    async function reload() {
        setRegions(await fetchRegions());
    }
    return <CatalogRegionsContext.Provider value={{ regions, reload }}>{children}</CatalogRegionsContext.Provider>;
}

export const useCatalogRegions = () => useContext(CatalogRegionsContext);
