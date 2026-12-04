
import { gmaps } from '../lib/links';
import { ExternalLink, Fact, SourceLink } from './common';
import { Modal, ModalHead } from './Modal';
import type { Stop } from '../types';
import { arrivalLabel, stopDestination } from '../lib/itinerary';

import { StopWeather } from './StopWeather';
import { HoursSummary } from './ScheduleExtras';

interface StopDetailDialogProps {
    date: string;
    timeZone?: string;
    /** 표시할 장소. null 이면 모달이 닫힙니다. */
    stop: Stop | null;
    /** 정보 확인일 (출처 옆에 표시) */
    checkedAt?: string;
    onClose: () => void;
    onEdit?: () => void;
}

export function StopDetailDialog({ stop, date, timeZone, checkedAt, onClose, onEdit }: StopDetailDialogProps) {
    return (
        <Modal open={!!stop} onClose={onClose} labelledBy="detail-title">
            {stop && (
                <>
                    <ModalHead
                        id="detail-title"
                        subtitle={stop.kind}
                        title={stop.title}
                        onClose={onClose}
                    />
                    <div className="px-[25px] py-5 text-[13px] max-phone:p-[18px]">
                        {stop.note && <p className="whitespace-pre-wrap">{stop.note}</p>}
                        <div className="my-[18px] grid gap-[7px]">

                            {stop.fee && <Fact label="비용">{stop.fee}</Fact>}
                            {stop.parking && <Fact label="주차">{stop.parking}</Fact>}
                            {stop.query && <Fact label="검색">{stop.query}</Fact>}
                            {stop.arrival && <Fact label="도착">{arrivalLabel(stop.arrival)}</Fact>}
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5">
                            <ExternalLink href={gmaps(stopDestination(stop), true, stop.mode)} className="navlink">구글지도 길찾기</ExternalLink>
                            {stop.localQuery && <ExternalLink href={gmaps(stop.localQuery)}>현지어 검색</ExternalLink>}
                            {/* 주차장 검색어가 있을 때만 주차장 길찾기 제공 */}
                            {stop.parkingQuery && (
                                <ExternalLink href={gmaps(stop.parkingQuery, true)} className="btn btn-outline">주차장 길찾기</ExternalLink>
                            )}
                        </div>
                        <HoursSummary stop={stop} date={date} />
                        <StopWeather stop={stop} date={date} timeZone={timeZone} />
                        <p className="mt-3 text-[11px] text-muted">
                            <SourceLink url={stop.source} /> · {checkedAt ? `${checkedAt.replace(/-/g, '.')} 확인` : '확인일 미기재'} / 비용·운영은 현장 공지 우선
                        </p>
                    </div>
                    {onEdit && <div className="flex justify-end border-t border-line p-4"><button type="button" className="btn btn-outline min-h-11" onClick={onEdit}>편집</button></div>}
                </>
            )}
        </Modal>
    );
}
