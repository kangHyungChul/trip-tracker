import { CATALOG_REGIONS, type CatalogRegionFilter } from '../lib/catalogRegions';

export function CatalogRegionFilters({ value, onChange }: {
    value: CatalogRegionFilter;
    onChange: (value: CatalogRegionFilter) => void;
}) {
    const region = CATALOG_REGIONS.find(item => item.key === value.region);
    return <div className="grid grid-cols-2 gap-2">
        <select aria-label="큰 지역" className="place-field min-w-0 text-sm" value={value.region}
            onChange={event => onChange({ region: event.target.value, area: '' })}>
            <option value="">전체 지역</option>
            {CATALOG_REGIONS.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
            <option value="other">기타 지역·좌표 미등록</option>
        </select>
        <select aria-label="세부 지역" className="place-field min-w-0 text-sm" value={value.area} disabled={!region}
            onChange={event => onChange({ ...value, area: event.target.value })}>
            <option value="">전체 세부 지역</option>
            {region?.areas.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
            {region && <option value="other">기타 주변 지역</option>}
        </select>
    </div>;
}
