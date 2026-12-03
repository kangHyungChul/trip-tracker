import type { ReactNode, RefObject } from 'react';
import { BottomSheet, type SheetHeights, type SheetSnap } from './BottomSheet';

interface PlannerSlots {
    header: ReactNode;
    dayTabs: ReactNode;
    heading: ReactNode;
    list: ReactNode;
    dayInfo: ReactNode;
    map: ReactNode;
    dialogs: ReactNode;
}

export function DesktopPlannerLayout({ header, dayTabs, heading, list, dayInfo, map, dialogs, tagline, scrollerRef }: PlannerSlots & {
    tagline: string;
    scrollerRef: RefObject<HTMLDivElement | null>;
}) {
    return <>
        <div className="flex h-dvh min-h-0 flex-col overflow-hidden">
            <div className="shrink-0">{header}</div>
            <main className="flex min-h-0 flex-1 overflow-hidden">
                <aside aria-label="여행 일정 목록" className="flex min-w-0 w-[clamp(360px,34vw,424px)] shrink-0 flex-col overflow-hidden border-r border-line bg-paper">
                    {dayTabs}
                    <div ref={scrollerRef} className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-5 wrap-anywhere">
                        {heading}
                        {list}
                        <div className="mt-5">{dayInfo}</div>
                        {tagline && <details className="mt-4 border-t border-line pt-3 text-xs"><summary className="cursor-pointer text-muted">여행 소개</summary><p className="mt-2 whitespace-pre-wrap">{tagline}</p></details>}
                    </div>
                </aside>
                <section aria-label="일별 여행 지도" className="min-h-0 min-w-0 flex-1">{map}</section>
            </main>
        </div>
        {dialogs}
    </>;
}

export function PhonePlannerLayout({ header, dayTabs, heading, list, dayInfo, map, dialogs, intro, snap, onSnapChange, onHeightsChange, scrollerRef }: PlannerSlots & {
    intro: ReactNode;
    snap: SheetSnap;
    onSnapChange: (snap: SheetSnap) => void;
    onHeightsChange: (heights: SheetHeights) => void;
    scrollerRef: RefObject<HTMLDivElement | null>;
}) {
    return (
        <>
            {/* h-dvh: 주소창이 접히고 펴지는 것까지 반영한 실제 화면 높이. 페이지 자체는 스크롤되지 않습니다. */}
            <div className="flex h-dvh flex-col overflow-hidden">
                {header}
                {dayTabs}
                {/* relative: 지도 위에 바텀시트를 겹쳐 놓는 기준 영역 */}
                <div className="relative min-h-0 flex-1">
                    {map}
                    <BottomSheet
                        snap={snap}
                        onSnapChange={onSnapChange}
                        onHeightsChange={onHeightsChange}
                        scrollerRef={scrollerRef}
                        header={heading}
                    >
                        {list}
                        <div className="mt-6">{dayInfo}</div>
                        <div className="mt-4 border-t border-line">{intro}</div>
                    </BottomSheet>
                </div>
            </div>
            {dialogs}
        </>
    );
}

export function RegularPlannerLayout({ header, intro, dayTabs, empty, heading, map, dayInfo, list, dialogs }: PlannerSlots & {
    intro: ReactNode;
    empty?: ReactNode;
}) {
    return (
        <>
            {header}

            <main className="mx-auto max-w-[1500px] px-[5%] max-tab:px-[22px] max-phone:px-[15px] wide:px-[50px]">
                {intro}
                {dayTabs}

                {empty ?? (
                    <>
                        {heading}

                        <section className="grid grid-cols-[minmax(320px,0.9fr)_minmax(400px,1.1fr)] items-start gap-7 max-tab:grid-cols-1 max-tab:gap-[22px] print:block">
                            {/* ── 왼쪽: 지도·비용·안내 ── */}
                            <aside className="sticky top-5 max-tab:static print:hidden">
                                {map}
                                {dayInfo}
                            </aside>

                            {/* ── 오른쪽: 일정 / 장소 후보 목록 ── */}
                            {list}
                        </section>
                    </>
                )}
            </main>

            <footer className="mx-[5%] mt-10 mb-5 border-t border-line pt-5 text-[11px] text-muted max-phone:text-[11px] print:hidden">
                TRIP TRACKER
            </footer>

            {dialogs}
        </>
    );
}
