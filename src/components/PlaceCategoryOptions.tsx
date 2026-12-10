import { placeCategoryGroup, placeCategoryLabel } from '../lib/placeCategories';
import { useCatalogCategories } from '../hooks/useCatalogCategories';
import type { CandidateCategory } from '../types';

export function PlaceCategoryOptions({ all = false, existing }: { all?: boolean; existing?: CandidateCategory }) {
    const categories = useCatalogCategories();
    const original = existing ? placeCategoryGroup(existing) : undefined;
    return <>
        {all && <option value="">전체 카테고리</option>}
        {existing && !original && <option value={existing} disabled>{placeCategoryLabel(existing)} · 삭제된 카테고리</option>}
        {categories.map(group => <option key={group.key}
            value={existing && original?.key === group.key ? existing : group.key}>{group.label}</option>)}
    </>;
}

