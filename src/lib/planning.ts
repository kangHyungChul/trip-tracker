import type { BusinessHours, Candidate, Stop, Transport } from '../types';

export const modeLabels = { driving: '자동차', walking: '도보', transit: '대중교통' };

export const transportFields = {
    service: '교통수단 (예: 노면전차)', line: '노선·방면', board: '승차 정류장', alight: '하차 정류장',
    duration: '예상 이동시간', fare: '예상 요금', alternative: '도보 연결·대체 이동수단',
} satisfies Record<keyof Transport, string>;

export const businessFields = {
    open: '개점', close: '마감', lastOrder: '라스트오더',
    closedWeekdays: '정기휴무 (예: 월,화)',
    exceptions: '특별영업·휴무 (한 줄에 날짜와 시간, 예: 2026-12-29 10:00-18:00 17:30 또는 2026-12-30 휴무)',
    checkedAt: '정보 확인일', source: '공식 영업정보 URL',
} satisfies Record<keyof BusinessHours, string>;

export function effectiveStop(stop: Stop, candidates: ReadonlyMap<string, Candidate>): Stop {
    const id = stop.selectedCandidateId;
    const place = id && stop.candidateIds?.includes(id) ? candidates.get(id) : undefined;
    if (!place || place.lat === null || place.lng === null) return stop.selectedCandidateId ? { ...stop, selectedCandidateId: undefined } : stop;
    return {
        ...stop, title: place.name, query: place.query, localQuery: place.localQuery, lat: place.lat, lng: place.lng, arrival: undefined,
        icon: place.category, iconColor: place.iconColor, parking: place.parking, parkingQuery: '',
        source: place.source, businessHours: place.businessHours,
        kind: place.kind || stop.kind,
    };
}

export function localDateTime(timeZone: string | undefined, now: Date) {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(now);
    const get = (type: string) => parts.find(part => part.type === type)?.value;
    return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

export function businessStatus(hours: BusinessHours | undefined, date: string, start: string, end: string) {
    if (!hours || !date) return '영업정보 미확인';
    const special = hours.exceptions?.split('\n').map(line => line.trim()).find(line => line.startsWith(date + ' '));
    const weekday = '일월화수목금토'[new Date(date + 'T00:00:00Z').getUTCDay()];
    if (special?.slice(11).trim() === '휴무' || (!special && hours.closedWeekdays?.split(',').some(day => day.trim() === weekday))) return '방문일 휴무';
    const override = special?.slice(11).trim().match(/^(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})(?:\s+(\d{2}:\d{2}))?$/);
    const open = special ? override?.[1] : hours.open;
    const close = special ? override?.[2] : hours.close;
    const lastOrder = special ? override?.[3] : hours.lastOrder;
    const minutes = (time?: string) => time && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)
        ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : time === '24:00' ? 1440 : null;
    const opening = minutes(open);
    const closing = minutes(close);
    if (opening === null || closing === null) return '영업시간 미확인';
    const display = `${open}–${close}${lastOrder ? ` · 주문 마감 ${lastOrder}` : ''}`;
    const arrival = minutes(start);
    if (arrival === null) return display;
    const overnight = closing < opening;
    const closingTime = closing + (overnight ? 1440 : 0);
    const order = minutes(lastOrder);
    const orderTime = order === null ? null : order + (overnight && order < opening ? 1440 : 0);
    const departure = minutes(end);
    const finish = departure === null ? arrival : departure + (departure < arrival ? 1440 : 0);
    const warning = arrival < opening ? '개점 전 방문' : arrival >= closingTime ? '마감 후 도착'
        : orderTime !== null && arrival >= orderTime ? '주문 마감 후 도착'
        : finish > closingTime ? '방문 중 마감'
        : closingTime - finish <= 30 || (orderTime !== null && orderTime - arrival <= 30) ? '마감 임박' : '';
    return [warning, display].filter(Boolean).join(' · ');
}
