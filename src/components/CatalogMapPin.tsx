import type { StopIcon } from '../lib/stopIcons';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';

export function CatalogMapPin({ category, color, active, count }: { category: StopIcon; color?: string; active: boolean; count?: number }) {
    return (
        <span className={`relative block rounded-xl border bg-paper p-0.5 shadow-md transition-transform ${active ? 'scale-125 border-green ring-2 ring-green' : 'border-line'}`}>
            <PlaceCategoryIcon category={category} color={color} />
            {count && <span aria-hidden="true" className="absolute -top-2 -right-2 min-w-5 rounded-full bg-green px-1 text-center text-[10px] font-semibold text-white">{count}</span>}
        </span>
    );
}

