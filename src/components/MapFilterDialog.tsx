import type { StopIcon } from '../lib/stopIcons';
import { PLACE_CATEGORIES } from '../lib/placeCategories';
import { Modal, ModalHead } from './Modal';

interface Props {
    open: boolean;
    onClose: () => void;
    categories: StopIcon[];
    showCandidates: boolean;
    onShowCandidatesChange: (show: boolean) => void;
    hiddenCategories: ReadonlySet<StopIcon>;
    onToggleCategory: (category: StopIcon, visible: boolean) => void;
    onReset: () => void;
}
export function MapFilterDialog({ open, onClose, categories, showCandidates, onShowCandidatesChange, hiddenCategories, onToggleCategory, onReset }: Props) {
    return (
        <Modal open={open} onClose={onClose} labelledBy="map-filters-heading" size="small">
            <ModalHead id="map-filters-heading" title="지도 카테고리 필터" onClose={onClose} />
            <div className="space-y-3 p-5">
                <label className="flex items-center gap-2"><input type="checkbox" checked={showCandidates} onChange={event => onShowCandidatesChange(event.target.checked)} />장소 후보 표시</label>
                <button type="button" className="btn btn-outline btn-sm" onClick={onReset}>전체 선택</button>
                <div className="grid grid-cols-2 gap-2">
                    {PLACE_CATEGORIES.map(group => {
                        const present = categories.filter(category => group.categories.includes(category));
                        if (!present.length) return null;
                        return <label key={group.key} className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={present.some(category => !hiddenCategories.has(category))}
                                onChange={event => present.forEach(category => onToggleCategory(category, event.currentTarget.checked))} />
                            {group.label}
                        </label>;
                    })}
                </div>
            </div>
        </Modal>
    );
}
