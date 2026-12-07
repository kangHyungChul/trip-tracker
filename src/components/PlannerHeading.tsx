import { Pencil, Plus } from 'lucide-react';
import { DayWeather } from './StopWeather';
import type { Day } from '../types';

interface Props {
    day: Day;
    candidates: boolean;
    tripTitle: string;
    timeZone?: string;
    layout: 'desktop' | 'phone' | 'regular';
    onEditDay?: () => void;
    onAdd?: () => void;
}

const layouts = {
    desktop: { wrapper: 'flex items-center gap-3 border-b border-line py-4', subtitle: 'truncate text-xs text-muted', title: 'min-w-0 wrap-anywhere text-xl font-bold' },
    phone: { wrapper: 'flex items-center gap-2 px-4 pb-2', subtitle: '', title: 'm-0 line-clamp-2 min-w-0 wrap-anywhere text-lg leading-snug font-bold' },
    regular: { wrapper: 'mt-7 mb-5 flex items-center justify-between gap-3 max-tab:mt-5 max-tab:mb-4', subtitle: 'eyebrow', title: 'm-0 text-2xl font-bold' },
};

/** 화면별 크기만 달리하고, 탭의 제목·편집·추가 동작은 한곳에서 관리합니다. */
export function PlannerHeading({ day, candidates, tripTitle, layout, timeZone, onEditDay, onAdd }: Props) {
    const styles = layouts[layout];
    const title = candidates ? '장소 후보' : day.title;
    const subtitle = candidates ? '여행 전체 공통' : layout === 'desktop' ? tripTitle : [day.subtitle, day.hotel].filter(Boolean).join(' · ');
    const Heading = layout === 'desktop' ? 'h1' : 'h2';
    return <div className={styles.wrapper}>
        <div className="min-w-0 flex-1">
            {subtitle && layout !== 'phone' && <p className={styles.subtitle} title={subtitle}>{subtitle}</p>}
            <div className="flex min-w-0 items-center gap-1">
                <Heading className={styles.title} title={title}>{title}</Heading>
                {!candidates && onEditDay && <button type="button" className="icon-btn icon-btn-sm" onClick={onEditDay} aria-label="날짜 편집" title="날짜 편집"><Pencil className="size-4" /></button>}
            </div>
            {!candidates && <DayWeather day={day} timeZone={timeZone} />}
        </div>
        {onAdd && <button type="button" className={`btn shrink-0 print:hidden ${layout === 'phone' ? 'min-h-10 px-2 text-primary-ink hover:underline' : 'btn-primary'}`} onClick={onAdd}>
            <Plus className="size-4" aria-hidden="true" />{candidates ? '후보 추가' : '장소 추가'}
        </button>}
    </div>;
}
