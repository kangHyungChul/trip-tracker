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
    onAdd: () => void;
}

export function DayTabs({ days, selectedId, activeRef, onSelect, onAdd }: Props) {
    const scrollRef = useRef<HTMLElement>(null);
    useEffect(() => {
        if (scrollRef.current) return attachDragScroll(scrollRef.current);
    }, []);
    return <nav ref={scrollRef} aria-label="여행 날짜" className="drag-scroll flex min-w-0 max-w-full shrink-0 scroll-px-2.5 gap-1.5 overflow-x-auto border-b border-line bg-paper px-2.5 py-2 [scrollbar-width:none]">
        {days.map((day, index) => {
            const active = day.id === selectedId;
            const weekday = weekdayOf(day.date);
            const label = day.date ? `${shortDate(day.date)}${weekday ? `(${weekday})` : ''}` : '미정';
            return <button key={day.id} ref={active ? activeRef : undefined} type="button" onClick={() => onSelect(day.id)} aria-current={active ? 'date' : undefined} title={[day.title, day.dateNote].filter(Boolean).join(' · ')} className={`shrink-0 rounded-full border px-3.5 py-[7px] text-[13px] whitespace-nowrap transition-colors ${active ? 'border-green bg-green text-white' : 'border-transparent bg-bg text-ink hover:bg-light'}`}>
                <b className="font-semibold">{index + 1}일차</b><span className={`tabular-nums ${active ? 'text-white/80' : 'text-muted'}`}> {label}</span>
            </button>;
        })}
        <button type="button" onClick={onAdd} className="shrink-0 rounded-full border border-dashed border-[#b9cfd1] px-3.5 py-[7px] text-[13px] font-semibold whitespace-nowrap text-accent-strong hover:bg-light" aria-label="날짜 추가"><Plus className="icon mr-0.5" />날짜</button>
    </nav>;
}
