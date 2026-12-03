import { PLACE_CATEGORIES } from '../lib/placeCategories';

const options = [{ key: '', label: '전체' }, ...PLACE_CATEGORIES];

export function PlaceCategoryChips({ value, onChange, disabled, className = '' }: {
    value: string;
    onChange: (category: string) => void;
    disabled?: boolean;
    className?: string;
}) {
    return (
        <div role="group" aria-label="장소 카테고리" className={`flex flex-wrap gap-1.5 ${className}`}>
            {options.map(({ key, label }) => (
                <button key={key} type="button" aria-pressed={value === key} disabled={disabled}
                    className={`rounded-full border px-3 py-1.5 text-sm font-medium ${value === key ? 'border-green bg-light text-accent-ink' : 'border-line bg-paper text-muted hover:text-ink'}`}
                    onClick={() => onChange(key)}>{label}</button>
            ))}
        </div>
    );
}
