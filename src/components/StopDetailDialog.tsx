
import { gmaps } from '../lib/links';
import { ExternalLink, Fact, SourceLink } from './common';
import { Modal, ModalFooter, ModalHead } from './Modal';
import type { Stop } from '../types';
import { stopDestination } from '../lib/itinerary';

import { StopWeather } from './StopWeather';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';
import { stopIconName } from './StopIcon';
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
                        icon={<PlaceCategoryIcon category={stopIconName(stop)} color={stop.iconColor} />}
                        subtitle={stop.kind}
                        title={stop.title}
                        onClose={onClose}
                    />
                    <div className="grid gap-4 px-6 py-5 text-sm max-phone:p-4">
                        {stop.note && <p className="whitespace-pre-wrap">{stop.note}</p>}
                        <div className="grid gap-2">
                            {stop.fee && <Fact label="비용">{stop.fee}</Fact>}
                            {stop.parking && <Fact label="주차">{stop.parking}</Fact>}
                            {/* 영업시간은 직접 입력한 경우에만 표시 (입력하지 않은 장소마다 '미확인'이 붙지 않도록) */}
                            {stop.businessHours && <Fact label="영업"><HoursSummary stop={stop} date={date} inline /></Fact>}
                        </div>
                        <StopWeather stop={stop} date={date} timeZone={timeZone} />
                        <p className="text-xs text-muted">
                            <SourceLink url={stop.source} /> · {checkedAt ? `${checkedAt.replace(/-/g, '.')} 확인` : '확인일 미기재'} / 비용·운영은 현장 공지 우선
                        </p>
                    </div>
                    <ModalFooter>
                        {(stop.localQuery || stop.parkingQuery) && <div className="mr-auto flex flex-wrap gap-1">
                            {stop.localQuery && <ExternalLink href={gmaps(stop.localQuery)} className="btn btn-ghost btn-sm text-muted">현지어 검색</ExternalLink>}
                            {/* 주차장 검색어가 있을 때만 주차장 길찾기 제공 */}
                            {stop.parkingQuery && <ExternalLink href={gmaps(stop.parkingQuery, true)} className="btn btn-ghost btn-sm text-muted">주차장 길찾기</ExternalLink>}
                        </div>}
                        {onEdit && <button type="button" className="btn btn-outline" onClick={onEdit}>편집</button>}
                        <ExternalLink href={gmaps(stopDestination(stop), true, stop.mode)} className="btn btn-primary">길찾기</ExternalLink>
                    </ModalFooter>
                </>
            )}
        </Modal>
    );
}
