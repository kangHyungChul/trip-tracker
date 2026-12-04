import { PLACE_CATEGORIES } from '../lib/placeCategories';

const options = [{ key: '', label: '전체' }, ...PLACE_CATEGORIES];

export function PlaceCategoryChips({ value, onChange, disabled, scroll = false, className = '', ariaLabel = '장소 카테고리' }: {
    value: string;
    onChange: (category: string) => void;
    disabled?: boolean;
    scroll?: boolean;
    className?: string;
    ariaLabel?: string;
}) {
    return (
        <div role="group" aria-label={ariaLabel} className={`flex min-w-0 gap-1.5 ${scroll ? 'flex-nowrap overflow-x-auto pb-1' : 'flex-wrap'} ${className}`}>
            {options.map(({ key, label }) => (
                <button key={key} type="button" aria-pressed={value === key} disabled={disabled}
                    className={`min-h-9 shrink-0 whitespace-nowrap rounded-full max-phone:min-h-11 border px-3 py-1.5 text-sm font-medium ${value === key ? 'border-green bg-light text-accent-ink' : 'border-line bg-paper text-muted hover:text-ink'}`}
                    onClick={() => onChange(key)}>{label}</button>
            ))}
        </div>
    );
}
