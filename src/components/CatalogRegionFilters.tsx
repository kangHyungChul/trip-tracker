import type { CatalogRegionFilter } from '../lib/catalogRegions';
import { useCatalogRegions } from '../hooks/useCatalogRegions';

export function CatalogRegionFilters({ value, onChange, assignment = false, optional = false, emptyRegionLabel }: {
    value: CatalogRegionFilter;
    onChange: (value: CatalogRegionFilter) => void;
    assignment?: boolean;
    optional?: boolean;
    emptyRegionLabel?: string;
}) {
    const { regions } = useCatalogRegions();
    const region = regions.find(item => item.key === value.region);
    return <div className="grid grid-cols-2 gap-2">
        <select aria-label="대지역" name={assignment ? 'catalog_region' : undefined} required={assignment && !optional} className="place-field min-w-0 text-sm" value={value.region}
            onChange={event => onChange({ region: event.target.value, area: '' })}>
            <option value="">{emptyRegionLabel ?? (optional ? '기본 지역 없음' : assignment ? '대지역 선택' : '전체 지역')}</option>
            {regions.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
            {!assignment && <option value="other">미분류 지역</option>}
        </select>
        <select aria-label="소지역" name={assignment ? 'catalog_area' : undefined} className="place-field min-w-0 text-sm" value={value.area} disabled={!region}
            onChange={event => onChange({ ...value, area: event.target.value })}>
            <option value="">{assignment ? '소지역 선택 (선택)' : '전체 소지역'}</option>
            {region?.areas.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
            {region && !assignment && <option value="other">소지역 미지정</option>}
        </select>
    </div>;
}
