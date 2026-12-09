// 장소 후보 카드. 장소 후보 탭에서 사용합니다. (일정 카드와 같은 크기·구성)
//  아이콘 배지: 지도에서 보기 / 카드 본문: 상세 / + 버튼: 일정에 추가

import { MapPinOff, Plus } from 'lucide-react';
import type { Candidate } from '../types';
import { StopIcon } from './StopIcon';
import { placeCategoryIcon, placeCategoryLabel } from '../lib/placeCategories';
import { DEFAULT_CANDIDATE_COLOR, iconMarkerStyle } from '../lib/iconColors';
import { isInteractiveTarget } from '../lib/dom';

interface CandidateCardProps {
    candidate: Candidate;
    selected: boolean;
    /** 배지 버튼: 지도에서 해당 후보로 이동 */
    onFocus: (id: string) => void;
    onDetail?: (id: string) => void;
    onSchedule?: (id: string) => void;
    scheduled?: boolean;
}

export function CandidateCard({ candidate, selected, onFocus, onDetail, onSchedule, scheduled }: CandidateCardProps) {
    const located = candidate.lat !== null && candidate.lng !== null;
    const open = () => { if (onDetail) onDetail(candidate.id); else if (located) onFocus(candidate.id); };
    const summary = [placeCategoryLabel(candidate.category), candidate.kind || candidate.note].filter(Boolean).join(' · ');
    return (
        <article
            id={`item-${candidate.id}`}
            onClick={event => { if (!isInteractiveTarget(event.target)) open(); }}
            className={`planner-card schedule-card min-w-0 scroll-mt-4 wrap-anywhere print:break-inside-avoid ${located || onDetail ? 'cursor-pointer' : ''} ${selected ? 'planner-card-selected' : ''}`}
        >
            <div className="flex items-center gap-2.5">
                {/* 지도 배지와 같은 모양의 버튼. 위치가 없으면 지도 이동 대신 비활성 */}
                <button
                    type="button"
                    onClick={() => onFocus(candidate.id)}
                    disabled={!located}
                    aria-label={`${candidate.name} 지도 보기`}
                    title={located ? '지도에서 보기' : '위치 없음'}
                    aria-current={selected ? 'location' : undefined}
                    className="grid size-[30px] shrink-0 place-items-center rounded-md"
                    style={iconMarkerStyle(candidate.iconColor ?? DEFAULT_CANDIDATE_COLOR)}
                >
                    <StopIcon name={candidate.catalogIcon ?? placeCategoryIcon(candidate.category)} className="size-4" />
                </button>
                <div className="min-w-0 flex-1">
                    <h3 className="m-0 flex min-w-0 flex-wrap items-center gap-x-1.5 text-base leading-snug font-semibold">
                        <button type="button" className="min-w-0 text-left wrap-anywhere" onClick={open}>{candidate.name}</button>
                        {scheduled && <span className="shrink-0 rounded bg-primary-soft px-1.5 text-xs font-medium text-primary-ink">일정에 있음</span>}
                        {!located && <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-muted">
                            <MapPinOff aria-hidden="true" className="size-3.5" />위치 없음
                        </span>}
                    </h3>
                    {summary && <p className="mt-0.5 line-clamp-1 text-sm leading-snug text-muted">{summary}</p>}
                </div>
                {onSchedule && <button type="button" onClick={() => onSchedule(candidate.id)}
                    className="-m-1.5 grid size-10 shrink-0 place-items-center rounded-lg text-primary-ink hover:bg-primary-soft print:hidden"
                    aria-label={`${candidate.name} 일정에 추가`} title="일정에 추가">
                    <Plus className="size-5" aria-hidden="true" />
                </button>}
            </div>
        </article>
    );
}
