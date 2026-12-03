import type { ReactNode } from 'react';
import { ArrowUpDown, Check, Clock, Search } from 'lucide-react';
import type { Stop } from '../types';
import { SortableStopList } from './SortableStopList';

export type TripListView = 'route' | 'candidates';

interface Props {
    stops: Stop[];
    candidateCount: number;
    catalogHref: string;
    layout: 'phone' | 'desktop' | 'regular';
    view: TripListView;
    onViewChange: (view: TripListView) => void;
    search: string;
    onSearchChange: (value: string) => void;
    reorder: boolean;
    toggleReorder: () => void;
    reorderStops: (stops: Stop[]) => void;
    onLive: () => void;
    candidates: ReactNode;
    schedule: ReactNode;
}
export function TripListSection({ stops, candidateCount, catalogHref, layout, view, onViewChange, search, onSearchChange, reorder, toggleReorder, reorderStops, onLive, candidates, schedule }: Props) {
    return (
        <section className="min-w-0">
            {/* 탭 줄 고정 위치: 휴대폰은 바텀시트 목록 맨 위(top-0), 좁은 화면은 상단 바·날짜 탭 아래 */}
            <div
                className={`mb-3.5 flex min-w-0 justify-between gap-2.5 print:hidden ${layout !== 'regular' ? 'flex-col items-stretch' : 'flex-wrap items-center'} ${
                    layout !== 'regular' ? 'sticky top-0 z-[2] bg-paper py-3' : 'max-tab:sticky max-tab:top-[52px] max-tab:z-[2] max-tab:bg-bg max-tab:py-[9px] max-phone:top-[75px]'
                }`}
            >
                <div role="group" aria-label="목록 보기" className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg p-1">
                    {(
                        [
                            ['route', '일정', stops.length],
                            ['candidates', '장소 후보', candidateCount],
                        ] as const
                    ).map(([key, label, count]) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => onViewChange(key)}
                            aria-pressed={view === key}
                            className={`flex min-h-8 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold whitespace-nowrap ${view === key ? 'bg-paper text-accent-ink shadow-sm' : 'text-muted hover:bg-paper/70'}`}
                        >
                            {label}<span className={`rounded-full px-1.5 text-[11px] tabular-nums ${view === key ? 'bg-light' : 'bg-paper'}`}>{count}</span>
                        </button>
                    ))}
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    {!reorder && <a href={catalogHref} className="inline-flex min-h-9 shrink-0 items-center rounded-[10px] border border-line bg-paper px-2 text-xs font-semibold whitespace-nowrap no-underline">장소 추가</a>}
                    {/* 순서 편집 중에는 검색으로 일부만 보이면 순서가 헷갈리므로 검색칸을 숨깁니다. */}
                    {!reorder && (
                        <label className="flex min-h-9 min-w-24 flex-1 items-center gap-2 rounded-[10px] border border-line bg-bg px-2.5">
                            {/* 돋보기 SVG 아이콘 (장식용) */}
                            <Search className="icon shrink-0 text-[12px] text-muted" />
                            <input
                                type="search"
                                placeholder={view === 'candidates' ? '후보 검색' : '장소 검색'}
                                aria-label={view === 'candidates' ? '후보 검색' : '장소 검색'}
                                value={search}
                                onChange={event => onSearchChange(event.target.value)}
                                className="w-full min-w-0 border-0 bg-transparent p-[3px] text-[13px] max-phone:text-[16px] max-phone:placeholder:text-[13px]"
                            />
                        </label>
                    )}
                    {view === 'route' && <button type="button" className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-[10px] border border-[#b9d7d9] bg-light px-2 text-xs font-semibold whitespace-nowrap text-accent-ink hover:bg-accent-hover" onClick={onLive}><Clock className="icon" />지금 일정</button>}
                    {view === 'route' && (
                        <button
                            type="button"
                            className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-[10px] border border-line px-2 text-xs font-semibold whitespace-nowrap ${reorder ? 'bg-green text-white' : 'bg-paper text-ink hover:bg-bg'}`}
                            onClick={toggleReorder}
                            disabled={!reorder && stops.length < 2}
                        >
                            {reorder ? (
                                <>
                                    <Check className="icon" />완료
                                </>
                            ) : (
                                <>
                                    <ArrowUpDown className="icon" />순서 편집
                                </>
                            )}
                        </button>
                    )}
                </div>
            </div>

            {view === 'candidates' ? (
                candidates
            ) : reorder ? (
                <>
                    <p className="mb-3 text-[12px] text-muted">왼쪽 손잡이를 끌어 순서를 바꾸세요. 바뀐 순서는 바로 저장됩니다.</p>
                    <SortableStopList stops={stops} onReorder={reorderStops} />
                </>
            ) : schedule}
        </section>
    );
}
