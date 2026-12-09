// 직접 등록하는 장소 후보 추가·편집 모달. (등록 장소에서 가져온 후보는 TripCatalogPlaceDialog 사용)
// 기본: 위치·이름·카테고리·소개·영업시간·주차 / 접어 둔 칸: 추가 정보(휴무 알림용 영업시간, 아이콘, 출처)

import { BusinessHoursFields } from './BusinessHoursFields';
import { useState, type FormEvent } from 'react';
import { DEFAULT_CANDIDATE_COLOR } from '../lib/iconColors';
import { blankCandidate, clone } from '../lib/trip';
import type { LatLng } from '../lib/coordinates';
import { Field, Row2 } from './FormFields';
import { Modal, ModalFooter, ModalHead } from './Modal';
import { PlaceLocator } from './PlaceLocator';
import type { Candidate } from '../types';
import { PlaceIconPicker } from './PlaceIconPicker';
import { PlaceCategoryOptions } from './PlaceCategoryOptions';
import { getCatalogCategories, isPlaceCategory, placeCategoryGroup, placeCategoryIcon } from '../lib/placeCategories';
import { isStopIcon } from '../lib/stopIcons';

interface CandidateEditDialogProps {
    open: boolean;
    /** 편집할 장소 후보. null 이면 새로 추가 */
    candidate: Candidate | null;
    /** 장소 이름 검색 시 이 근처를 우선 */
    bias?: LatLng | null;
    onClose: () => void;
    onSave: (candidate: Omit<Candidate, 'id'> & { id?: string }) => void;
    onDelete: (id: string) => void;
}


export function CandidateEditDialog(props: CandidateEditDialogProps) {
    return (
        <Modal guardEdits open={props.open} onClose={props.onClose} labelledBy="candidate-heading">
            <CandidateForm {...props} />
        </Modal>
    );
}

function CandidateForm({ candidate, bias, onClose, onSave, onDelete }: CandidateEditDialogProps) {
    // 처음 열릴 때 한 번만 폼 상태를 만듭니다. (새 후보는 빈 값, 좌표 null)
    const [draft, setDraft] = useState<Omit<Candidate, 'id'> & { id?: string }>(() => (candidate ? clone(candidate) :
        { ...blankCandidate(), category: getCatalogCategories()[0]?.key ?? 'other' }));
    const set = <K extends keyof Candidate>(key: K, value: Candidate[K]) => setDraft(prev => ({ ...prev, [key]: value }));
    // 텍스트 입력칸 공통 속성
    const text = (key: 'name' | 'menu' | 'budget' | 'kind' | 'hours' | 'parking' | 'source') => ({
        value: draft[key],
        onChange: (event: { target: { value: string } }) => set(key, event.target.value),
    });

    const submit = (event: FormEvent) => {
        event.preventDefault();
        onSave({
            ...draft,
            // 길찾기 검색어를 비워 두면 장소 이름으로 찾습니다.
            name: draft.name.trim(), query: draft.query.trim() || draft.name.trim(), menu: draft.menu.trim(), budget: draft.budget.trim(),
            kind: draft.kind.trim(), hours: draft.hours.trim(), parking: draft.parking.trim(), source: draft.source.trim(),
        });
    };

    return (
        <form onSubmit={submit}>
            <ModalHead id="candidate-heading" title={candidate ? '후보 편집' : '후보 추가'} subtitle="여행 전체에서 함께 쓰는 후보" onClose={onClose} />
            <div className="px-6 py-5 max-phone:p-4">
                <PlaceLocator
                    lat={draft.lat}
                    lng={draft.lng}
                    bias={bias}
                    query={draft.query}
                    localQuery={draft.localQuery}
                    onFound={place =>
                        setDraft(prev => ({
                            ...prev,
                            lat: place.lat,
                            lng: place.lng,
                            name: prev.name || place.name,
                            query: prev.query || place.name || place.address,
                        }))
                    }
                />
                <Field label="장소 이름"><input required {...text('name')} /></Field>
                <Field label="카테고리">
                    <select value={placeCategoryGroup(draft.category)?.key ?? draft.category} onChange={event => {
                        const selected = event.target.value;
                        if (isPlaceCategory(selected)) set('category', selected);
                    }}>
                        <PlaceCategoryOptions existing={placeCategoryGroup(draft.category) ? undefined : draft.category} />
                    </select>
                </Field>
                <Field label="선정 이유·스타일"><input {...text('kind')} /></Field>
                <Row2>
                    <Field label="메뉴·주요 정보 (선택)"><input {...text('menu')} /></Field>
                    <Field label="예상 예산"><input {...text('budget')} /></Field>
                </Row2>
                <Field label="영업시간·휴무"><input {...text('hours')} /></Field>
                <Field label="주차 안내"><input {...text('parking')} /></Field>
                <details className="rounded-xl border border-line p-3">
                    <summary className="cursor-pointer text-sm font-semibold">추가 정보</summary>
                    <div className="mt-4">
                        <BusinessHoursFields value={draft.businessHours} onChange={value => set('businessHours', value)} />
                        <PlaceIconPicker categories={isStopIcon(draft.category) ? placeCategoryGroup(draft.category)?.categories.filter(isStopIcon) : undefined}
                            value={draft.catalogIcon ?? placeCategoryIcon(draft.category)} onChange={value => set('catalogIcon', value)}
                            color={draft.iconColor ?? DEFAULT_CANDIDATE_COLOR} onColorChange={value => set('iconColor', value)} hint="후보 목록과 지도, 일정에 같은 아이콘이 표시됩니다." />
                        <Field label="출처 URL"><input type="url" {...text('source')} /></Field>
                    </div>
                </details>
            </div>
            <ModalFooter>
                {candidate && (
                    <button type="button" className="btn btn-danger mr-auto" onClick={() => onDelete(candidate.id)}>
                        삭제
                    </button>
                )}
                <button type="button" className="btn btn-outline" onClick={onClose}>취소</button>
                <button type="submit" className="btn btn-primary">{candidate ? '변경 내용 저장' : '후보 추가'}</button>
            </ModalFooter>
        </form>
    );
}
