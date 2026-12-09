import { dragScrollRef } from '../lib/dragScroll';
import { useCatalogCategories } from '../hooks/useCatalogCategories';

export function PlaceCategoryChips({ value, onChange, disabled, scroll = false, className = '', ariaLabel = '장소 카테고리' }: {
    value: readonly string[];
    onChange: (categories: string[]) => void;
    disabled?: boolean;
    scroll?: boolean;
    className?: string;
    ariaLabel?: string;
}) {
    const options = [{ key: '', label: '전체' }, ...useCatalogCategories()];
    return (
        // 가로 스크롤 줄은 PC 에서 마우스로 끌어 넘길 수 있게 합니다. (날짜 탭과 같은 동작)
        <div role="group" aria-label={ariaLabel} ref={scroll ? dragScrollRef : undefined}
            className={`flex min-w-0 gap-1.5 ${scroll ? 'drag-scroll scroll-row pr-6' : 'flex-wrap'} ${className}`}>
            {options.map(({ key, label }) => (
                <button key={key} type="button" aria-pressed={key === '' ? !value.length : value.includes(key)} disabled={disabled}
                    className="chip"
                    onClick={() => onChange(key === '' ? [] : value.includes(key) ? value.filter(item => item !== key) : [...value, key])}>{label}</button>
            ))}
        </div>
    );
}
