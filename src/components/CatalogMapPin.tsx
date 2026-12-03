import type { StopIcon } from '../lib/stopIcons';
import { iconMarkerStyle, isIconColor } from '../lib/iconColors';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';

export function CatalogMapPin({ category, color, active, count }: { category: StopIcon; color?: string; active: boolean; count?: number }) {
    const customColor = isIconColor(color) ? color : undefined;
    const customStyle = customColor ? { borderColor: customColor, outlineColor: customColor } : undefined;
    return (
        <span style={customStyle} className={`relative block rounded-xl border bg-paper p-0.5 shadow-md transition-transform ${active ? 'scale-125 border-green outline-2 outline-offset-1 outline-green' : 'border-line'}`}>
            <PlaceCategoryIcon category={category} color={customColor} />
            {count && <span aria-hidden="true" style={customColor ? iconMarkerStyle(customColor) : undefined}
                className="absolute -top-2 -right-2 min-w-5 rounded-full bg-green px-1 text-center text-[10px] font-semibold text-white">{count}</span>}
        </span>
    );
}

