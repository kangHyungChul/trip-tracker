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
    detail?: { id: string; heading: ReactNode; body: ReactNode };
}

export function DesktopMapWorkspace({ list, map, detail, dockRef, listLabel, mapLabel, detailLabel }: {
    list: ReactNode; map: ReactNode; detail?: PlannerSlots['detail']; dockRef?: RefObject<HTMLElement | null>;
    listLabel: string; mapLabel: string; detailLabel?: string;
}) {
    return <main className="flex min-h-0 flex-1 overflow-hidden">
        <aside aria-label={listLabel} className="flex min-w-0 w-[clamp(380px,35vw,496px)] shrink-0 flex-col overflow-hidden border-r border-line bg-paper">{list}</aside>
        <section aria-label={mapLabel} className="relative min-h-0 min-w-0 flex-1">
            {map}
            {detail && <DetailPane dockRef={dockRef} detail={detail} label={detailLabel}
                className="absolute inset-y-0 left-0 z-[4] w-[min(25rem,calc(100%-6rem))] border-r border-line pt-2 shadow-pop print:hidden" />}
        </section>
    </main>;
}

export function DesktopPlannerLayout({ header, dayTabs, heading, list, dayInfo, map, dialogs, detail, dockRef, tagline, scrollerRef }: PlannerSlots & {
    dockRef: RefObject<HTMLElement | null>;
    tagline: string;
    scrollerRef: RefObject<HTMLDivElement | null>;
}) {
    return <>
        <div className="flex h-dvh min-h-0 flex-col overflow-hidden">
            <div className="shrink-0">{header}</div>
            <DesktopMapWorkspace listLabel="여행 일정 목록" mapLabel="일별 여행 지도" map={map} detail={detail} dockRef={dockRef}
                list={<>
                    {dayTabs}
                    <div ref={scrollerRef} className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-5 wrap-anywhere">
                        {heading}
                        {list}
                        <div className="mt-5">{dayInfo}</div>
                        {tagline && <details className="mt-4 border-t border-line pt-3 text-xs"><summary className="cursor-pointer text-muted">여행 소개</summary><p className="mt-2 whitespace-pre-wrap">{tagline}</p></details>}
                    </div>
                </>} />
        </div>
        {dialogs}
    </>;
}

export function PhonePlannerLayout({ header, dayTabs, heading, list, dayInfo, map, dialogs, detail, intro, snap, onSnapChange, onHeightsChange, scrollerRef }: PlannerSlots & {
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
                        header={detail?.heading ?? heading}
                    >
                        <div hidden={Boolean(detail)}>{list}
                            <div className="mt-6">{dayInfo}</div>
                            <div className="mt-4 border-t border-line">{intro}</div>
                        </div>
                        {detail && <section aria-label="일정 장소 상세" className="-mx-3">{detail.body}</section>}
                    </BottomSheet>
                </div>
            </div>
            {dialogs}
        </>
    );
}

export function RegularPlannerLayout({ header, intro, dayTabs, empty, heading, map, dayInfo, list, dialogs, detail }: PlannerSlots & {
    intro: ReactNode;
    empty?: ReactNode;
}) {
    return (
        <>
            {header}

            <main className="mx-auto max-w-[1500px] px-[5%] max-tab:px-[22px] max-phone:px-4 wide:px-[50px]">
                {intro}
                {dayTabs}

                {empty ? (detail ? <DetailPane detail={detail} className="min-w-0 rounded-xl border border-line" /> : empty) : (
                    <>
                        {!detail && heading}

                        <section className="grid grid-cols-1 items-start gap-5 min-[680px]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] print:block">
                            {/* ── 왼쪽: 지도·비용·안내 ── */}
                            <aside className="min-w-0 top-5 min-[680px]:sticky print:hidden">
                                {map}
                                {dayInfo}
                            </aside>

                            {/* ── 오른쪽: 일정 / 장소 후보 목록 ── */}
                            <div hidden={Boolean(detail)}>{list}</div>
                            {detail && <DetailPane detail={detail} className="min-w-0 rounded-xl border border-line" />}
                        </section>
                    </>
                )}
            </main>

            <footer className="mx-[5%] mt-10 mb-5 border-t border-line pt-5 text-xs text-muted max-phone:text-xs print:hidden">
                TRIP TRACKER
            </footer>

            {dialogs}
        </>
    );
}

function DetailPane({ detail, className, dockRef, label = '일정 장소 상세' }: {
    detail: NonNullable<PlannerSlots["detail"]>; className: string; dockRef?: RefObject<HTMLElement | null>; label?: string;
}) {
    return <section ref={dockRef} aria-label={label} className={"flex min-w-0 flex-col overflow-hidden bg-paper " + className}>
        {detail.heading}
        <div key={detail.id} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{detail.body}</div>
    </section>;
}
