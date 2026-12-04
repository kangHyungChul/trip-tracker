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
        <div role="group" aria-label={ariaLabel} className={`flex min-w-0 gap-1.5 ${scroll ? 'scroll-row pr-6' : 'flex-wrap'} ${className}`}>
            {options.map(({ key, label }) => (
                <button key={key} type="button" aria-pressed={value === key} disabled={disabled}
                    className="chip"
                    onClick={() => onChange(key)}>{label}</button>
            ))}
        </div>
    );
}
