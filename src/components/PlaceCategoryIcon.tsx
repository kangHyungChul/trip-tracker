import { STOP_ICON_LABELS, type StopIcon as Category } from '../lib/stopIcons';
import { StopIcon } from './StopIcon';
import { iconMarkerStyle } from '../lib/iconColors';

export function PlaceCategoryIcon({ category, color }: { category: Category; color?: string }) {
    return (
        <span title={STOP_ICON_LABELS[category]} style={color ? iconMarkerStyle(color) : undefined} className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-ink">
            <StopIcon name={category} className="size-[18px]" />
        </span>
    );
}

