import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { SHEET_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { BottomSheet, type SheetHeights, type SheetSnap } from './BottomSheet';
import { DesktopMapWorkspace } from './PlannerLayouts';

export function usePlaceSheetLayout() {
    return useMediaQuery(SHEET_QUERY);
}

export function PlaceMapLayout({ map, heading, children, label, mapActions, workspace, sheet, onBottomInsetChange }: {
    map: ReactNode; heading: ReactNode; children: ReactNode; label: string; mapActions?: ReactNode;
    onBottomInsetChange?: (inset: number) => void;
    sheet?: { snap: SheetSnap; onSnapChange: (snap: SheetSnap) => void };
    workspace?: {
        scroller: RefObject<HTMLDivElement | null>;
        dock: RefObject<HTMLElement | null>;
        detail?: { id: string; heading: ReactNode; body: ReactNode };
    };
}) {
    const compact = usePlaceSheetLayout();
    const [localSnap, setLocalSnap] = useState<SheetSnap>('half');
    const snap = sheet?.snap ?? localSnap;
    const setSnap = sheet?.onSnapChange ?? setLocalSnap;
    const [heights, setHeights] = useState<SheetHeights>();
    const scroller = useRef<HTMLDivElement>(null);
    const detail = workspace?.detail;
    const bottomInset = compact ? heights?.[snap] ?? 0 : 0;
    useEffect(() => { onBottomInsetChange?.(bottomInset); }, [bottomInset, onBottomInsetChange]);
    if (workspace && !compact) return <DesktopMapWorkspace listLabel={label} mapLabel="장소 탐색 지도"
        map={map} detail={detail} detailLabel="장소 상세" dockRef={workspace.dock}
        list={<div ref={workspace.scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {heading}{children}
        </div>} />;
    return <div role={workspace ? 'main' : undefined} className={`relative isolate min-w-0 overflow-hidden bg-paper ${compact
        ? 'min-h-0 flex-1' : 'grid rounded-2xl border border-line h-[clamp(30rem,72dvh,48rem)] grid-cols-[minmax(0,1fr)_minmax(18rem,0.62fr)]'}`}>
        <div className="relative h-full min-h-0 min-w-0">{map}</div>
        {compact && heights && snap !== 'full' && mapActions &&
            <div className="pointer-events-none absolute inset-x-3 z-[2] flex min-h-10 items-center justify-center transition-[bottom] [&>*]:pointer-events-auto"
                style={{ bottom: heights[snap] + 10 }}>{mapActions}</div>}
        {compact
            ? <BottomSheet snap={snap} onSnapChange={setSnap} onHeightsChange={mapActions || onBottomInsetChange ? setHeights : undefined}
                scrollerRef={workspace?.scroller ?? scroller} header={detail?.heading ?? heading} label={label} contentPadding="">
                <div hidden={Boolean(detail)}>{children}</div>
                {detail && <section aria-label="장소 상세">{detail.body}</section>}
            </BottomSheet>
            : <section aria-label={label} className="flex min-h-0 min-w-0 flex-col border-l border-line">
                {heading}
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
            </section>}
    </div>;
}
