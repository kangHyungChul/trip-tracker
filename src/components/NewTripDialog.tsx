// 새 여행 만들기 모달: 기간이 있으면 날짜별 일정을 함께 만듭니다.

import { tripDateCount } from '../lib/trip';
import { useState, type FormEvent } from 'react';
import { Modal, ModalFooter, ModalHead } from './Modal';
import { CatalogRegionFilters } from './CatalogRegionFilters';
import { ALL_CATALOG_REGIONS, type CatalogRegionFilter } from '../lib/catalogRegions';

interface NewTripDialogProps {
    open: boolean;
    onClose: () => void;
    onCreate: (title: string, region: CatalogRegionFilter | null, start: string, end: string) => void;
}

export function NewTripDialog(props: NewTripDialogProps) {
    return (
        <Modal guardEdits open={props.open} onClose={props.onClose} labelledBy="new-trip-heading">
            <NewTripForm {...props} />
        </Modal>
    );
}

function NewTripForm({ onClose, onCreate }: NewTripDialogProps) {
    const [title, setTitle] = useState('');
    const [region, setRegion] = useState(ALL_CATALOG_REGIONS);
    const [start, setStart] = useState('');
    const [end, setEnd] = useState('');
    const validRange = tripDateCount(start, end) !== undefined;
    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (title.trim() && validRange) onCreate(title.trim(), region.region ? region : null, start, end);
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
                <fieldset className="grid grid-cols-2 gap-2">
                    <legend className="text-sm font-semibold">여행 기간 (선택)</legend>
                    <label className="field min-w-0">시작일<input type="date" value={start} onChange={event => setStart(event.target.value)} /></label>
                    <label className="field min-w-0">종료일<input type="date" value={end} min={start || undefined} onChange={event => setEnd(event.target.value)} /></label>
                </fieldset>
                {!validRange && <p className="text-sm text-danger">시작일과 종료일을 최대 30일 범위로 지정해 주세요.</p>}
                <div className="mt-3 grid gap-1.5">
                    <h3 className="text-sm font-semibold">여행 기본 지역 (선택)</h3>
                    <CatalogRegionFilters assignment optional value={region} onChange={setRegion} />
                </div>
                <p className="mt-2 text-xs text-muted">일정에 장소를 추가할 때 이 지역을 먼저 보여줍니다.</p>
            </div>
            <ModalFooter>
                <button type="button" className="btn btn-outline" onClick={onClose}>취소</button>
                <button type="submit" className="btn btn-primary" disabled={!title.trim() || !validRange}>여행 만들기</button>
            </ModalFooter>
        </form>
    );
}
