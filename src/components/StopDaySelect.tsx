import type { Day } from '../types';

export interface StopDayOptions {
    current: string;
    days: readonly Pick<Day, 'id' | 'date' | 'title' | 'stops'>[];
}

export function StopDaySelect({ options, value, onChange }: { options?: StopDayOptions; value: string; onChange: (id: string) => void }) {
    if (!options || options.days.length < 2) return null;
    return <label className="field">일정 날짜
        <select value={value || options.current} onChange={event => onChange(event.target.value)}>
            {options.days.map(day => <option key={day.id} value={day.id}>{day.title}{day.date && ` · ${day.date}`}</option>)}
        </select>
        {value && value !== options.current && <span className="mt-1 block text-xs text-muted">선택한 날짜의 마지막에 추가됩니다. 기존 구간 상세는 다시 확인해 주세요.</span>}
    </label>;
}
