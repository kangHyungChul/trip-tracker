import { useEffect, useRef, type RefObject } from 'react';
import { attachDragScroll } from '../lib/dragScroll';
import { Plus } from 'lucide-react';
import { shortDate, weekdayOf } from '../lib/datetime';
import type { Day } from '../types';

interface Props {
    days: Day[];
    selectedId?: string;
    activeRef: RefObject<HTMLButtonElement | null>;
    onSelect: (id: string) => void;
    onAdd?: () => void;
}

export function DayTabs({ days, selectedId, activeRef, onSelect, onAdd }: Props) {
    const scrollRef = useRef<HTMLElement>(null);
    useEffect(() => {
        if (scrollRef.current) return attachDragScroll(scrollRef.current);
    }, []);
    return <nav ref={scrollRef} aria-label="여행 날짜" className="drag-scroll scroll-row min-w-0 max-w-full shrink-0 scroll-px-3 gap-1.5 border-b border-line bg-paper px-3 py-2 pr-8">
        {days.map((day, index) => {
            const active = day.id === selectedId;
            const weekday = weekdayOf(day.date);
            const label = day.date ? `${shortDate(day.date)}${weekday ? `(${weekday})` : ''}` : '미정';
            return <button key={day.id} ref={active ? activeRef : undefined} type="button" onClick={() => onSelect(day.id)} aria-current={active ? 'date' : undefined} title={[day.title, day.dateNote].filter(Boolean).join(' · ')} className={`chip gap-1.5 ${active ? '' : 'text-ink'}`}>
                <b className="font-semibold tabular-nums">{index + 1}일차</b><span className={active ? 'font-normal text-white/80' : 'font-normal text-muted'}>{label}</span>
            </button>;
        })}
        {onAdd && <button type="button" onClick={onAdd} className="chip border-dashed font-semibold text-primary-ink" aria-label="날짜 추가"><Plus className="icon mr-0.5" />날짜</button>}
    </nav>;
}
