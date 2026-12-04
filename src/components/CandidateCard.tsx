// 장소 후보 카드. 장소 후보 탭에서 사용합니다.

import { ChevronDown, MapPinOff, Plus } from 'lucide-react';
import { gmaps } from '../lib/links';
import { ExternalLink, Fact } from './common';
import type { Candidate } from '../types';
import { StopIcon } from './StopIcon';
import { placeCategoryLabel } from '../lib/placeCategories';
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
    return (
        <article
            id={`item-${candidate.id}`}
            // 본문은 상세를 열고, 아이콘 버튼은 지도 위치로 이동합니다.
            onClick={event => {
                if (!isInteractiveTarget(event.target)) { if (onDetail) onDetail(candidate.id); else if (located) onFocus(candidate.id); }
            }}
            className={`planner-card min-w-0 scroll-mt-4 wrap-anywhere print:break-inside-avoid ${located || onDetail ? 'cursor-pointer' : ''} ${selected ? 'planner-card-selected' : ''}`}
        >
            <div className="flex items-start gap-2.5">
                {/* 지도 배지와 같은 모양의 버튼. 위치가 없으면 지도 이동 대신 비활성 */}
                <button
                    type="button"
                    onClick={() => onFocus(candidate.id)}
                    disabled={!located}
                    aria-label={`${candidate.name} 지도 보기`}
                    title={located ? '지도에서 보기' : '위치 없음'}
                    aria-current={selected ? 'location' : undefined}
                    className="grid size-[30px] shrink-0 place-items-center rounded-[7px]"
                    style={iconMarkerStyle(candidate.iconColor ?? DEFAULT_CANDIDATE_COLOR)}
                >
                    <StopIcon name={candidate.catalogIcon ?? candidate.category} className="size-4" />
                </button>
                <div className="min-w-0 flex-1">
                    <p className="mb-0.5 flex min-w-0 flex-wrap items-center gap-x-2 text-xs font-medium text-muted">
                        <span>{placeCategoryLabel(candidate.category)}</span>
                        {scheduled && <span className="rounded bg-primary-soft px-1.5 text-primary-ink">일정에 있음</span>}
                    </p>
                    <h3 className="m-0 text-base leading-snug font-semibold">{candidate.name}</h3>
                    {candidate.kind && <p className="mt-0.5 line-clamp-1 text-sm text-muted">{candidate.kind}</p>}
                </div>
            </div>
            <div className="planner-card-content">
                {candidate.note && <p className="mt-2 line-clamp-2 whitespace-pre-wrap text-sm text-muted">{candidate.note}</p>}
                {candidate.menu && <p className="mt-2 line-clamp-2 text-sm leading-relaxed whitespace-pre-wrap text-muted">{candidate.menu}</p>}
                {candidate.hours && <div className="mt-2 text-xs"><Fact label="영업">{candidate.hours}</Fact></div>}
                {(candidate.budget || candidate.parking) && <details className="group mt-2 text-xs text-muted">
                    <summary className="-mx-1 inline-flex min-h-8 cursor-pointer list-none items-center gap-1 rounded-md px-1 font-medium hover:bg-sunken hover:text-ink [&::-webkit-details-marker]:hidden">
                        비용·주차 정보<ChevronDown aria-hidden="true" className="size-3.5 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="mt-1 grid gap-1">
                        {candidate.budget && <Fact label="비용">{candidate.budget}</Fact>}
                        {candidate.parking && <Fact label="주차">{candidate.parking}</Fact>}
                    </div>
                </details>}
                {!located && <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                    <MapPinOff aria-hidden="true" className="size-3.5 shrink-0" />위치 미등록
                </p>}
                <div className="mt-3 flex flex-wrap items-center gap-2 print:hidden">
                    {onSchedule && <button type="button" className="btn btn-soft btn-sm" onClick={() => onSchedule(candidate.id)}><Plus className="icon" />일정에 추가</button>}
                    <ExternalLink href={gmaps(candidate.query, true)} className="navlink">길찾기</ExternalLink>
                    {onDetail && <button type="button" onClick={() => onDetail(candidate.id)} className="btn btn-ghost btn-sm text-muted">자세히</button>}
                </div>
            </div>
        </article>
    );
}
