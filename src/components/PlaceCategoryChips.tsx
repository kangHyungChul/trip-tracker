import { dragScrollRef } from '../lib/dragScroll';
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
        // 가로 스크롤 줄은 PC 에서 마우스로 끌어 넘길 수 있게 합니다. (날짜 탭과 같은 동작)
        <div role="group" aria-label={ariaLabel} ref={scroll ? dragScrollRef : undefined}
            className={`flex min-w-0 gap-1.5 ${scroll ? 'drag-scroll scroll-row pr-6' : 'flex-wrap'} ${className}`}>
            {options.map(({ key, label }) => (
                <button key={key} type="button" aria-pressed={value === key} disabled={disabled}
                    className="chip"
                    onClick={() => onChange(key)}>{label}</button>
            ))}
        </div>
    );
}
