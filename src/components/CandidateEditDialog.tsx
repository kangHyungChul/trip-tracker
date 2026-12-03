// 날짜에 속하지 않는 장소 후보 추가·편집 모달.
// 위치는 구글지도 URL 또는 장소 이름으로 가져옵니다.

import { BusinessHoursFields } from './BusinessHoursFields';
import { useState, type FormEvent } from 'react';
import { DEFAULT_CANDIDATE_COLOR } from '../lib/iconColors';
import { blankCandidate, clone } from '../lib/trip';
import type { LatLng } from '../lib/placeLookup';
import { Hint } from './common';
import { Field, Row2 } from './FormFields';
import { Modal, ModalFooter, ModalHead } from './Modal';
import { PlaceLocator } from './PlaceLocator';
import type { Candidate } from '../types';
import { PlaceIconPicker } from './PlaceIconPicker';
import { PlaceCategoryOptions } from './PlaceCategoryOptions';
import { placeCategoryGroup } from '../lib/placeCategories';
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
        <Modal open={props.open} onClose={props.onClose} labelledBy="candidate-heading">
            <CandidateForm {...props} />
        </Modal>
    );
}

function CandidateForm({ candidate, bias, onClose, onSave, onDelete }: CandidateEditDialogProps) {
    // 처음 열릴 때 한 번만 폼 상태를 만듭니다. (새 후보는 빈 값, 좌표 null)
    const [draft, setDraft] = useState<Omit<Candidate, 'id'> & { id?: string }>(() => (candidate ? clone(candidate) : blankCandidate()));
    const set = <K extends keyof Candidate>(key: K, value: Candidate[K]) => setDraft(prev => ({ ...prev, [key]: value }));
    // 텍스트 입력칸 공통 속성
    const text = (key: 'name' | 'query' | 'menu' | 'budget' | 'kind' | 'hours' | 'parking' | 'source') => ({
        value: draft[key],
        onChange: (event: { target: { value: string } }) => set(key, event.target.value),
    });

    const submit = (event: FormEvent) => {
        event.preventDefault();
        onSave({
            ...draft,
            name: draft.name.trim(), query: draft.query.trim(), menu: draft.menu.trim(), budget: draft.budget.trim(),
            kind: draft.kind.trim(), hours: draft.hours.trim(), parking: draft.parking.trim(), source: draft.source.trim(),
        });
    };

    return (
        <form onSubmit={submit}>
            <ModalHead id="candidate-heading" title={candidate ? '후보 편집' : '후보 추가'} onClose={onClose} />
            <div className="px-[25px] py-[22px] max-phone:p-[18px]">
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
                <Field label="구글지도 검색어·주소 (길찾기 목적지)"><input required {...text('query')} /></Field>
                <Field label="현지어 검색어 (우선 검색 결과가 없을 때)"><input value={draft.localQuery ?? ''} onChange={event => set('localQuery', event.target.value)} /></Field>
                <Field label="카테고리">
                    <select value={placeCategoryGroup(draft.category)?.key ?? 'other'} onChange={event => {
                        const selected = event.target.value;
                        if (isStopIcon(selected)) set('category', selected);
                    }}>
                        <PlaceCategoryOptions />
                    </select>
                </Field>
                <details className="mb-4 rounded-lg border border-line p-3">
                    <summary className="cursor-pointer text-sm font-semibold">아이콘과 색상</summary>
                    <div className="mt-3"><PlaceIconPicker categories={placeCategoryGroup(draft.category)?.categories} value={draft.category} onChange={value => set('category', value)} color={draft.iconColor ?? DEFAULT_CANDIDATE_COLOR} onColorChange={value => set('iconColor', value)} hint="후보 목록과 지도, 일정에 같은 아이콘이 표시됩니다." /></div>
                </details>
                <Row2>
                    <Field label="메뉴·주요 정보 (선택)"><input {...text('menu')} /></Field>
                    <Field label="예상 예산"><input {...text('budget')} /></Field>
                </Row2>
                <Field label="선정 이유·스타일"><input {...text('kind')} /></Field>
                <Field label="영업시간·휴무"><input {...text('hours')} /></Field>
                <Field label="주차 안내"><input {...text('parking')} /></Field>
                <BusinessHoursFields value={draft.businessHours} onChange={value => set('businessHours', value)} />
                <Field label="출처 URL"><input type="url" {...text('source')} /></Field>
                <Hint>후보는 여행 전체에서 공유하며 날짜에 속하지 않습니다. 방문을 정하면 ‘일정에 추가’에서 날짜와 순서를 선택하세요.</Hint>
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
