// 일정 목록의 장소 카드 1개.

import { gmaps } from '../lib/links';
import { ExternalLink, Fact } from './common';
import { isInteractiveTarget } from '../lib/dom';
import type { Stop } from '../types';
import { StopIcon, stopIconName } from './StopIcon';
import { iconMarkerStyle, DEFAULT_CANDIDATE_COLOR } from '../lib/iconColors';
import { arrivalLabel, stopDestination } from '../lib/itinerary';
import type { ReactNode } from 'react';

interface StopCardProps {
    extras?: ReactNode;
    stop: Stop;
    /** 지도와 같은 방문 순번 (검색으로 걸러져도 원래 순번 유지) */
    number: number;
    selected: boolean;
    /** 번호 버튼: 지도에서 해당 핀으로 이동 */
    onFocus: (id: string) => void;
    onToggleDone?: (id: string, done: boolean) => void;
    onDetail: (id: string) => void;
}

export function StopCard({ stop, number, selected, onFocus, onToggleDone, onDetail, extras }: StopCardProps) {
    return (
        <article
            // id 는 지도 핀 클릭 시 이 카드로 스크롤하기 위해 사용합니다.
            id={`item-${stop.id}`}
            // 본문을 누르면 상세 정보를 열고, 번호 버튼은 지도 위치로 이동합니다.
            onClick={event => {
                if (!isInteractiveTarget(event.target)) onDetail(stop.id);
            }}
            className={[
                'planner-card min-w-0 cursor-pointer scroll-mt-4 wrap-anywhere print:break-inside-avoid print:shadow-none',
                selected ? 'planner-card-selected' : '',
                stop.done && !selected ? 'opacity-[0.66]' : '',
            ].join(' ')}
        >
            <div className="flex items-start gap-2.5">
                <button
                    type="button"
                    onClick={() => onFocus(stop.id)}
                    aria-label={`${number}번 지도 보기`}
                    aria-current={selected ? 'location' : undefined}
                    className="stop-no"
                >
                    {number}
                </button>
                <div className="min-w-0 flex-1">
                    {stop.kind && <p className="mb-0.5 text-xs font-medium text-muted">{stop.kind}</p>}
                    <h3 className="m-0 flex items-start gap-2 text-base leading-snug font-semibold">
                        <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-[5px]" style={iconMarkerStyle(stop.iconColor ?? DEFAULT_CANDIDATE_COLOR)}>
                            <StopIcon name={stopIconName(stop)} className="size-3.5" />
                        </span>
                        <span className={`min-w-0 wrap-anywhere ${stop.done ? 'line-through' : ''}`}>{stop.title}</span>
                    </h3>
                </div>
                {onToggleDone && <label className="-m-1.5 grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-sunken print:hidden" title="방문 완료">
                    <input type="checkbox" checked={stop.done} onChange={event => onToggleDone(stop.id, event.target.checked)}
                        aria-label={`${stop.title} 방문 완료`} className="size-[18px] cursor-pointer" />
                </label>}
            </div>
            <div className="planner-card-content">
                {stop.note && <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed whitespace-pre-wrap text-muted print:line-clamp-none">{stop.note}</p>}
                {(stop.arrival || stop.fee) && <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {stop.arrival && <Fact label="도착">{arrivalLabel(stop.arrival)}</Fact>}
                    {stop.fee && <Fact label="비용">{stop.fee}</Fact>}
                </div>}
                {extras}
                <div className="mt-3 flex flex-wrap items-center gap-2 print:hidden">
                    <ExternalLink href={gmaps(stopDestination(stop), true, stop.mode)} className="navlink">길찾기</ExternalLink>
                    <button type="button" onClick={() => onDetail(stop.id)} className="btn btn-ghost btn-sm text-muted">자세히</button>
                </div>
            </div>
        </article>
    );
}
