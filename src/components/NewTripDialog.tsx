// 새 여행 만들기 모달: 이름만 입력하면 빈 여행을 만들고, 날짜는 여행 화면에서 하나씩 추가합니다.

import { useState, type FormEvent } from 'react';
import { Modal, ModalFooter, ModalHead } from './Modal';
import { CatalogRegionFilters } from './CatalogRegionFilters';
import { ALL_CATALOG_REGIONS, type CatalogRegionFilter } from '../lib/catalogRegions';

interface NewTripDialogProps {
    open: boolean;
    onClose: () => void;
    onCreate: (title: string, region: CatalogRegionFilter | null) => void;
}

export function NewTripDialog(props: NewTripDialogProps) {
    return (
        <Modal open={props.open} onClose={props.onClose} labelledBy="new-trip-heading">
            <NewTripForm {...props} />
        </Modal>
    );
}

function NewTripForm({ onClose, onCreate }: NewTripDialogProps) {
    const [title, setTitle] = useState('');
    const [region, setRegion] = useState(ALL_CATALOG_REGIONS);
    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (title.trim()) onCreate(title.trim(), region.region ? region : null);
    };
    return (
        <form onSubmit={submit}>
            <ModalHead id="new-trip-heading" title="새 여행 만들기" onClose={onClose} />
            <div className="px-6 py-5 max-phone:p-4">
                <label className="field">
                    여행 이름
                    {/* data-autofocus: 모달이 열리면 바로 입력할 수 있게 (Modal 이 포커스를 줌) */}
                    <input required data-autofocus maxLength={100} placeholder="예: 오사카 가족 여행" value={title} onChange={event => setTitle(event.target.value)} />
                </label>
                <div className="mt-3 grid gap-1.5">
                    <h3 className="text-sm font-semibold">여행 기본 지역 (선택)</h3>
                    <CatalogRegionFilters assignment optional value={region} onChange={setRegion} />
                </div>
                <p className="mt-2 text-xs text-muted">일정에 장소를 추가할 때 이 지역을 먼저 보여줍니다.</p>
            </div>
            <ModalFooter>
                <button type="button" className="btn btn-outline" onClick={onClose}>취소</button>
                <button type="submit" className="btn btn-primary" disabled={!title.trim()}>여행 만들기</button>
            </ModalFooter>
        </form>
    );
}
