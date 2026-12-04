import { useRef, useState, type ReactNode } from 'react';
import { Check, Pencil, Search, SlidersHorizontal, X } from 'lucide-react';
import { PLACE_CATEGORIES } from '../lib/placeCategories';
import type { Stop } from '../types';
import { SortableStopList } from './SortableStopList';
import { PlaceCategoryChips } from './PlaceCategoryChips';

export type TripListView = 'route' | 'candidates';

interface Props {
    stops: Stop[];
    candidateCount: number;
    layout: 'phone' | 'desktop' | 'regular';
    view: TripListView;
    onViewChange: (view: TripListView) => void;
    search: string;
    onSearchChange: (value: string) => void;
    category: string;
    onCategoryChange: (value: string) => void;
    reorder: boolean;
    toggleReorder?: () => void;
    reorderStops: (stops: Stop[]) => void;
    onEditStop: (id: string) => void;
    onDeleteStop: (id: string) => void;
    candidates: ReactNode;
    schedule: ReactNode;
}
export function TripListSection({ stops, candidateCount, layout, view, onViewChange, search, onSearchChange, category, onCategoryChange, reorder, toggleReorder, reorderStops, onEditStop, onDeleteStop, candidates, schedule }: Props) {
    const searchInput = useRef<HTMLInputElement>(null);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const phone = layout === 'phone';
    const showChips = !reorder && (!phone || filtersOpen || Boolean(category));
    const categoryLabel = PLACE_CATEGORIES.find(item => item.key === category)?.label;
    return (
        <section className="min-w-0">
            {/* 탭 줄 고정 위치: 휴대폰은 바텀시트 목록 맨 위(top-0), 좁은 화면은 상단 바·날짜 탭 아래 */}
            <div
                className={`mb-2 flex min-w-0 items-center gap-2 print:hidden ${
                    phone ? 'sticky top-0 z-[2] bg-paper py-1' : layout === 'desktop'
                        ? 'sticky top-0 z-[2] flex-wrap bg-paper py-3' : 'flex-wrap max-tab:sticky max-tab:top-[52px] max-tab:z-[2] max-tab:bg-bg max-tab:py-2 max-phone:top-[75px]'
                }`}
            >
                <div role="group" aria-label="목록 보기" className="segmented shrink-0">
                    {(
                        [
                            ['route', '일정', stops.length],
                            ['candidates', phone ? '후보' : '장소 후보', candidateCount],
                        ] as const
                    ).map(([key, label, count]) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => onViewChange(key)}
                            aria-pressed={view === key}
                        >
                            {label}<span className="text-xs font-medium tabular-nums text-faint">{count}</span>
                        </button>
                    ))}
                </div>
                <div className="flex min-w-0 flex-1 items-center gap-2">

                    {/* 순서 편집 중에는 검색으로 일부만 보이면 순서가 헷갈리므로 검색칸을 숨깁니다. */}
                    {!reorder && (
                        <div className="flex min-h-10 min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-line-strong bg-paper pl-3 pr-1 focus-within:border-primary">
                            {/* 돋보기 SVG 아이콘 (장식용) */}
                            <Search className="size-4 shrink-0 text-faint" />
                            <input
                                ref={searchInput} type="search"
                                placeholder={view === 'candidates' ? '후보 검색' : '장소 검색'}
                                aria-label={view === 'candidates' ? '후보 검색' : '장소 검색'}
                                value={search}
                                onChange={event => onSearchChange(event.target.value)}
                                className="w-full min-w-0 border-0 bg-transparent px-0 text-sm outline-none focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
                            />
                            {search && <button type="button" className="icon-btn icon-btn-sm"
                                aria-label="검색어 지우기" onClick={() => { onSearchChange(''); searchInput.current?.focus(); }}><X className="size-4" aria-hidden="true" /></button>}
                        </div>
                    )}
                    {phone && !reorder && <button type="button" aria-expanded={showChips} aria-label={categoryLabel ? `필터: ${categoryLabel}` : '카테고리 필터'}
                        className={`icon-btn relative border ${category ? 'border-primary bg-primary-soft text-primary-ink' : showChips ? 'border-ink bg-sunken text-ink' : 'border-line-strong bg-paper text-ink'}`}
                        onClick={() => setFiltersOpen(open => !open)}>
                        <SlidersHorizontal className="size-4" aria-hidden="true" />
                        {category && <span className="absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-paper bg-primary" />}
                    </button>}
                    {view === 'route' && toggleReorder && (
                        <button
                            type="button"
                            className={phone && !reorder ? 'icon-btn border border-line-strong bg-paper text-ink' : `btn shrink-0 px-3 ${reorder ? 'btn-primary' : 'btn-outline'}`}
                            onClick={toggleReorder}
                            disabled={!reorder && !stops.length}
                            aria-label={reorder ? '순서 편집 완료' : '순서 편집'}
                        >
                            {reorder ? (
                                <>
                                    <Check className="icon" />완료
                                </>
                            ) : (
                                <>
                                    <Pencil className="icon" />{!phone && '편집'}
                                </>
                            )}
                        </button>
                    )}
                </div>
            </div>

            {showChips && <PlaceCategoryChips scroll value={category} onChange={onCategoryChange} ariaLabel={view === 'route' ? '일정 장소 카테고리' : '후보 카테고리'}
                className={`mb-3 ${phone ? '-mx-4 px-4' : ''}`} />}
            {view === 'candidates' ? (
                candidates
            ) : reorder ? (
                <>
                    <p className="mb-3 text-xs text-muted">변경은 바로 저장됩니다. 손잡이를 끌어 순서를 바꾸거나 각 장소의 편집·삭제 버튼을 사용하세요.</p>
                    {stops.length ? <SortableStopList stops={stops} onReorder={reorderStops} onEdit={onEditStop} onDelete={onDeleteStop} />
                        : <p className="rounded-lg border border-dashed border-line p-4 text-center text-sm text-muted">이 날짜에 남은 장소가 없습니다.</p>}
                </>
            ) : schedule}
        </section>
    );
}
