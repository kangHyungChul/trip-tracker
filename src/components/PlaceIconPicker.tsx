import { useId } from 'react';
import { StopIcon, STOP_ICON_OPTIONS } from './StopIcon';
import type { StopIcon as IconName } from '../lib/stopIcons';
import { ColorPicker } from './ColorPicker';
import { iconMarkerStyle } from '../lib/iconColors';

interface Props {
    value: IconName;
    categories?: readonly IconName[];
    onChange: (value: IconName) => void;
    hint?: string;
    color?: string;
    onColorChange?: (color: string) => void;
    onColorReset?: () => void;
    legend?: string;
    className?: string;
}

/** 일정과 후보가 같은 아이콘·선택 상태·키보드 조작을 사용합니다. */
export function PlaceIconPicker({ value, onChange, hint, color, onColorChange, onColorReset, categories, legend = '지도 아이콘', className = 'mb-5' }: Props) {
    const groupName = useId();
    return <div className={className}><fieldset>
        <legend className="mb-2 text-sm font-semibold">{legend}</legend>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(44px,1fr))] gap-2">
            {STOP_ICON_OPTIONS.filter(([name]) => !categories || categories.includes(name)).map(([name, label]) => (
                <label key={name} title={label} className={`grid min-h-10 cursor-pointer place-items-center rounded-lg border p-1 ${value === name ? 'border-ink bg-bg' : 'border-line bg-paper'}`}>
                    <input type="radio" name={groupName} aria-label={label} value={name} checked={value === name} onChange={() => onChange(name)} className="sr-only peer" />
                    <span className="grid h-8 w-8 place-items-center rounded-lg peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-primary" style={iconMarkerStyle(color)}><StopIcon name={name} className="size-5" /></span>
                </label>
            ))}
        </div>
        {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
    </fieldset>{onColorChange && <ColorPicker value={color} onChange={onColorChange} onReset={onColorReset} />}</div>;
}
