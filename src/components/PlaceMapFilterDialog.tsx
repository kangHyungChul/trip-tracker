// 휴대폰 장소 탐색: 지도 위 '지역'·'내 주변' 칩을 눌렀을 때 조건을 고르는 창

import { useState } from 'react';
import { Modal, ModalHead } from './Modal';
import { CatalogRegionFilters } from './CatalogRegionFilters';
import type { CatalogRegionFilter } from '../lib/catalogRegions';
import { NEARBY_RADII, radiusLabel } from '../lib/placeCatalog';

type Kind = 'region' | 'nearby';
interface Props {
    kind?: Kind;
    region: CatalogRegionFilter;
    radius: number;
    loading: boolean;
    onClose: () => void;
    onRegion: (region: CatalogRegionFilter) => void;
    onNearby: (radius: number) => void;
}

export function PlaceMapFilterDialog({ kind, onClose, ...props }: Props) {
    return (
        <Modal open={Boolean(kind)} onClose={onClose} labelledBy="place-map-filter-title">
            {/* key: 창을 열 때마다 현재 조건으로 초안을 새로 시작합니다. */}
            {kind && <FilterForm key={kind} kind={kind} onClose={onClose} {...props} />}
        </Modal>
    );
}

function FilterForm({ kind, region, radius, loading, onClose, onRegion, onNearby }: Props & { kind: Kind }) {
    const [draftRegion, setDraftRegion] = useState(region);
    const [draftRadius, setDraftRadius] = useState(radius);
    return <>
        <ModalHead id="place-map-filter-title" title={kind === 'region' ? '지역별 검색' : '내 주변 검색'} onClose={onClose} />
        <form className="grid gap-4 p-4" onSubmit={event => {
            event.preventDefault();
            onClose();
            if (kind === 'region') onRegion(draftRegion);
            else onNearby(draftRadius);
        }}>
            {kind === 'region' ? <CatalogRegionFilters value={draftRegion} onChange={setDraftRegion} />
                : <label className="place-field-label">내 위치 반경
                    <select className="place-field" value={draftRadius} onChange={event => setDraftRadius(Number(event.target.value))}>
                        {NEARBY_RADII.map(value => <option key={value} value={value}>{radiusLabel(value)}</option>)}
                    </select>
                </label>}
            <button type="submit" className="btn btn-primary min-h-10 justify-self-end" disabled={loading}>검색</button>
        </form>
    </>;
}
