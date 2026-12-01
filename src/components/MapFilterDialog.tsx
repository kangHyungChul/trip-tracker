import type { Dispatch, SetStateAction } from 'react';
import { STOP_ICON_LABELS, type StopIcon } from '../lib/stopIcons';
import { Modal, ModalHead } from './Modal';

interface Props {
    open: boolean;
    onClose: () => void;
    categories: StopIcon[];
    showCandidates: boolean;
    setShowCandidates: (show: boolean) => void;
    hiddenCategories: ReadonlySet<StopIcon>;
    setHiddenCategories: Dispatch<SetStateAction<Set<StopIcon>>>;
}
export function MapFilterDialog({ open, onClose, categories, showCandidates, setShowCandidates, hiddenCategories, setHiddenCategories }: Props) {
    return (
        <Modal open={open} onClose={onClose} labelledBy="map-filters-heading" size="small">
            <ModalHead id="map-filters-heading" title="지도 카테고리 필터" onClose={onClose} />
            <div className="space-y-3 p-5">
                <label className="flex items-center gap-2"><input type="checkbox" checked={showCandidates} onChange={event => setShowCandidates(event.target.checked)} />장소 후보 표시</label>
                <button type="button" className="btn btn-mini" onClick={() => { setHiddenCategories(new Set()); setShowCandidates(true); }}>전체 선택</button>
                <div className="grid grid-cols-2 gap-2">
                    {categories.map(category => <label key={category} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={!hiddenCategories.has(category)} onChange={event => {
                            const checked = event.target.checked;
                            setHiddenCategories(previous => {
                                const next = new Set(previous);
                                if (checked) next.delete(category); else next.add(category);
                                return next;
                            });
                        }} />{STOP_ICON_LABELS[category]}</label>)}
                </div>
            </div>
        </Modal>
    );
}
