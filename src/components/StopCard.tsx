// 일정 목록의 장소 카드 1개.

import { formatTime } from '../lib/datetime';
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
    onToggleDone: (id: string, done: boolean) => void;
    onDetail: (id: string) => void;
    onEdit: (id: string) => void;
}

export function StopCard({ stop, number, selected, onFocus, onToggleDone, onDetail, onEdit, extras }: StopCardProps) {
    return (
        <article
            // id 는 지도 핀 클릭 시 이 카드로 스크롤하기 위해 사용합니다.
            id={`item-${stop.id}`}
            // 카드 아무 곳이나 누르면 지도에서 위치 보기 (안의 링크·버튼·체크박스는 각자 동작)
            onClick={event => {
                if (!isInteractiveTarget(event.target)) onFocus(stop.id);
            }}
            className={[
                'planner-card min-w-0 cursor-pointer scroll-mt-[15px] wrap-anywhere print:break-inside-avoid print:shadow-none',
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
                    className={`grid h-[30px] flex-[0_0_30px] place-items-center rounded-full border-2 text-[12px] font-bold tabular-nums ${selected ? 'border-accent-selected bg-accent-selected text-white' : 'border-route bg-paper text-accent-ink hover:bg-light'}`}
                >
                    {number}
                </button>
                <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
                        {/* 시작~종료 + 메모를 한 줄로 (예: "18:50~20:20", "17:45 예상") */}
                        <span className="text-[13px] font-bold tabular-nums text-accent-strong">{formatTime(stop.start, stop.end, stop.timeNote)}</span>
                        <span>{stop.duration}</span>
                        <span className="rounded-full bg-bg px-2 py-px text-[11px] text-muted">{stop.kind}</span>
                    </div>
                    <h3 className="m-0 flex items-start gap-2 text-[16px] leading-snug font-semibold tracking-[-0.3px]">
                        <span className="mt-px grid size-5 shrink-0 place-items-center rounded-md" style={iconMarkerStyle(stop.iconColor ?? DEFAULT_CANDIDATE_COLOR)}>
                            <StopIcon name={stopIconName(stop)} className="size-3.5" />
                        </span>
                        <span className={stop.done ? 'line-through' : undefined}>{stop.title}</span>
                    </h3>
                </div>
                <input
                    type="checkbox"
                    checked={stop.done}
                    onChange={event => onToggleDone(stop.id, event.target.checked)}
                    aria-label={`${stop.title} 방문 완료`}
                    className="mt-1 h-[19px] w-[19px] shrink-0 cursor-pointer p-0 accent-green print:hidden"
                />
            </div>
            <div className="planner-card-content">
                {stop.note && <p className="mt-2 text-[13px] leading-relaxed whitespace-pre-wrap text-muted">{stop.note}</p>}
                {(stop.arrival || stop.fee || stop.parking) && <div className="mt-2.5 grid gap-1 rounded-lg bg-bg px-3 py-2 text-xs">
                    {stop.arrival && <Fact label="도착">{arrivalLabel(stop.arrival)}</Fact>}
                    {stop.fee && <Fact label="비용">{stop.fee}</Fact>}
                    {stop.parking && <Fact label="주차">{stop.parking}</Fact>}
                </div>}
                {extras}
                <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 print:hidden">
                    <ExternalLink href={gmaps(stopDestination(stop), true, stop.mode)} className="navlink">길찾기</ExternalLink>
                    <button type="button" onClick={() => onDetail(stop.id)} className="min-h-8 rounded-lg border border-line bg-paper px-2.5 text-xs font-semibold text-ink hover:bg-bg">자세히</button>
                    <button type="button" onClick={() => onEdit(stop.id)} className="ml-auto min-h-8 rounded-lg px-2 text-xs font-medium text-muted hover:bg-bg">편집</button>
                </div>
            </div>
        </article>
    );
}
