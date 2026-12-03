import { PLACE_CATEGORIES, placeCategoryGroup } from '../lib/placeCategories';
import type { StopIcon } from '../lib/stopIcons';

export function PlaceCategoryOptions({ all = false, existing }: { all?: boolean; existing?: StopIcon }) {
    const original = existing && placeCategoryGroup(existing);
    return <>
        {all && <option value="">전체 카테고리</option>}
        {PLACE_CATEGORIES.map(group => <option key={group.key}
            value={existing && original?.key === group.key ? existing : group.key}>{group.label}</option>)}
    </>;
}

