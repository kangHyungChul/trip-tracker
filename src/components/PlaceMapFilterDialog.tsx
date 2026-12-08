import { useState } from 'react';
import { Modal, ModalHead } from './Modal';
import { NEARBY_RADII, radiusLabel } from '../lib/placeCatalog';

interface Props {
    open: boolean;
    radius: number;
    loading: boolean;
    onClose: () => void;
    onNearby: (radius: number) => void;
}

export function PlaceMapFilterDialog({ open, onClose, ...props }: Props) {
    return (
        <Modal open={open} onClose={onClose} labelledBy="place-map-filter-title">
            {open && <FilterForm onClose={onClose} {...props} />}
        </Modal>
    );
}

function FilterForm({ radius, loading, onClose, onNearby }: Omit<Props, 'open'>) {
    const [draftRadius, setDraftRadius] = useState(radius);
    return <>
        <ModalHead id="place-map-filter-title" title="내 주변 검색" onClose={onClose} />
        <form className="grid gap-4 p-4" onSubmit={event => {
            event.preventDefault();
            onClose();
            onNearby(draftRadius);
        }}>
            <label className="place-field-label">내 위치 반경
                    <select className="place-field" value={draftRadius} onChange={event => setDraftRadius(Number(event.target.value))}>
                        {NEARBY_RADII.map(value => <option key={value} value={value}>{radiusLabel(value)}</option>)}
                    </select>
            </label>
            <button type="submit" className="btn btn-primary min-h-10 justify-self-end" disabled={loading}>검색</button>
        </form>
    </>;
}
