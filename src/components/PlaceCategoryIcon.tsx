import { STOP_ICON_LABELS, type StopIcon as Category } from '../lib/stopIcons';
import { StopIcon } from './StopIcon';

export function PlaceCategoryIcon({ category }: { category: Category }) {
    return (
        <span title={STOP_ICON_LABELS[category]} className="grid size-8 shrink-0 place-items-center rounded-lg bg-light text-accent-ink">
            <StopIcon name={category} className="size-[18px]" />
        </span>
    );
}

