import { useEffect, useState } from 'react';
import { localDateTime } from '../lib/planning';
import type { Day, Stop } from '../types';
import { Modal, ModalHead } from './Modal';

export function LiveSchedule({ days, timeZone, onClose, onVisit }: {
    days: Day[];
    timeZone?: string;
    onClose: () => void;
    onVisit: (day: Day, stop: Stop) => void;
}) {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const timer = window.setInterval(() => setNow(new Date()), 15_000);
        return () => window.clearInterval(timer);
    }, []);
    const { date, time } = localDateTime(timeZone, now);
    const clock = `${date}T${time}`;
    const timed = days.flatMap(day => day.date ? day.stops.flatMap(stop => {
        if (!stop.start || stop.done) return [];
        const start = `${day.date}T${stop.start}`;
        const rollover = stop.end && stop.end < stop.start;
        const endDate = rollover ? new Date(Date.parse(day.date) + 86_400_000).toISOString().slice(0, 10) : day.date;
        return [{ day, stop, start, end: stop.end ? `${endDate}T${stop.end}` : '' }];
    }) : []).sort((left, right) => left.start.localeCompare(right.start));
    const next = timed.find(item => item.start > clock);
    const current = [...timed.entries()].reverse().find(([index, item]) => {
        if (item.start > clock) return false;
        if (item.end) return clock < item.end;
        const following = timed[index + 1];
        return item.day.date === date && clock < (following?.day.date === date ? following.start : `${date}T24:00`);
    })?.[1];
    return <Modal open onClose={onClose} labelledBy="live-schedule-heading">
        <ModalHead id="live-schedule-heading" title="지금 일정" subtitle={`${date} ${time} · ${timeZone || '기기 시간대'}`} onClose={onClose} />
        <div className="grid gap-3 p-5">
            {([['현재 일정', current], ['다음 일정', next]] as const).map(([label, item]) => (
                <section key={label} className="rounded-xl border border-line p-4">
                    <h3 className="mb-2 text-sm font-semibold">{label}</h3>
                    {item ? <>
                        <button type="button" className="text-left font-semibold text-green" onClick={() => onVisit(item.day, item.stop)}>{item.stop.title}</button>
                        <p className="text-sm text-muted">{item.day.date} · {item.stop.start}{item.stop.end && `–${item.stop.end}`}</p>
                        {item === current && item.end && <p className="text-sm text-muted">예정 종료까지 {Math.round((Date.parse(item.end + 'Z') - Date.parse(clock + 'Z')) / 60_000)}분</p>}
                    </> : <p className="text-sm text-muted">{label}이 없습니다.</p>}
                </section>
            ))}
        </div>
    </Modal>;
}
