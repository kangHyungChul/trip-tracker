import { StopIcon } from './StopIcon';
import type { StopIcon as IconName } from '../lib/stopIcons';

export interface SamePlaceItem {
    id: string;
    label: string;
    icon: IconName;
}

/** 같은 좌표에 겹친 장소 목록 (지도 정보창 안). 여행 지도·장소 지도가 함께 씁니다. */
export function SamePlaceList({ items, selectedId, onPick }: { items: SamePlaceItem[]; selectedId?: string; onPick: (id: string) => void }) {
    return (
        <div role="group" aria-label="같은 위치의 장소" className="grid max-h-36 gap-1 overflow-y-auto">
            {items.map(item => <button key={item.id} type="button" aria-pressed={item.id === selectedId} onClick={() => onPick(item.id)}
                className="flex items-center gap-2 rounded-md px-2 py-1 text-left text-xs hover:bg-primary-soft aria-pressed:bg-primary-soft aria-pressed:font-bold aria-pressed:text-primary-ink">
                <StopIcon name={item.icon} className="size-3.5 shrink-0" />{item.label}
            </button>)}
        </div>
    );
}
