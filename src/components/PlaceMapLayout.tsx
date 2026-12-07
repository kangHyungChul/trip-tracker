import { useRef, useState, type ReactNode } from 'react';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { BottomSheet, type SheetSnap } from './BottomSheet';

const PLACE_SHEET_QUERY = 'not all and (min-width: 48rem)';

export function usePlaceSheetLayout() {
    return useMediaQuery(PLACE_SHEET_QUERY);
}

export function PlaceMapLayout({ map, heading, children, label }: {
    map: ReactNode; heading: ReactNode; children: ReactNode; label: string;
}) {
    const compact = usePlaceSheetLayout();
    const [snap, setSnap] = useState<SheetSnap>('half');
    const scroller = useRef<HTMLDivElement>(null);
    return <div className={`relative isolate min-w-0 overflow-hidden bg-paper ${compact
        ? 'min-h-0 flex-1' : 'grid rounded-2xl border border-line h-[clamp(30rem,72dvh,48rem)] grid-cols-[minmax(0,1fr)_minmax(18rem,0.62fr)]'}`}>
        <div className="relative h-full min-h-0 min-w-0">{map}</div>
        {compact
            ? <BottomSheet snap={snap} onSnapChange={setSnap} scrollerRef={scroller} header={heading} label={label}>{children}</BottomSheet>
            : <section aria-label={label} className="flex min-h-0 min-w-0 flex-col border-l border-line">
                {heading}
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
            </section>}
    </div>;
}
