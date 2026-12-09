// 직접 등록한 일정 장소의 추가·편집 모달. (등록 장소에서 가져온 일정은 TripCatalogPlaceDialog 에서 메모·이동수단만 편집)
// 기본: 위치·이름·카테고리·이동수단·메모 / 접어 둔 칸: 비용·주차, 추가 정보(영업시간·아이콘·참고 URL·좌표)

import { StopDaySelect, type StopDayOptions } from './StopDaySelect';
import { useState, type FormEvent } from 'react';
import { currencySymbol } from '../lib/currency';
import { blankStop, clone } from '../lib/trip';
import { parseCoordinateFields, type LatLng } from '../lib/coordinates';
import { Hint } from './common';
import { Field, Row2 } from './FormFields';
import { Modal, ModalFooter, ModalHead } from './Modal';
import { PlaceLocator } from './PlaceLocator';
import { StopCreateForm } from './StopCreateForm';
import { PlaceCategoryOptions } from './PlaceCategoryOptions';
import { isPlaceCategory, placeCategoryGroup, placeCategoryIcon, placeCategoryLabel, stopCategory } from '../lib/placeCategories';
import { stopIconName } from './StopIcon';
import { PlaceIconPicker } from './PlaceIconPicker';
import { BusinessHoursFields } from './BusinessHoursFields';
import type { CostUnit, Stop, TravelMode } from '../types';

interface StopEditDialogProps {
    open: boolean;
    /** 편집할 장소. null 이면 새 장소 추가 */
    stop: Stop | null;
    hasPrevious?: boolean;
    dayOptions?: StopDayOptions;
    /** 장소 이름 검색 시 이 근처를 우선 (그날 첫 장소 좌표) */
    bias?: LatLng | null;
    /** 여행 통화 코드 (금액 입력칸 라벨에 표시) */
    currency: string;
    onClose: () => void;
    /** 저장 요청. id 가 없으면 새 장소입니다. 검증에 성공하면 부모가 모달을 닫습니다. */
    onSave: (stop: Omit<Stop, 'id'> & { id?: string }, targetDayId?: string) => void;
}

/**
 * 폼 입력 중 상태.
 * 숫자 필드는 입력 도중 빈 값·"-" 같은 중간 상태가 있어 문자열로 들고 있다가 저장할 때 숫자로 바꿉니다.
 * 좌표가 빈 문자열이면 "아직 위치 없음"입니다.
 */
type Draft = Omit<Stop, 'lat' | 'lng' | 'amount' | 'extraAmount' | 'id'> & {
    id?: string;
    lat: string;
    lng: string;
    amount: string;
    extraAmount: string;
};

/** 장소 데이터 → 폼 상태 (새 장소는 좌표 없이 시작) */
function toDraft(stop: Stop | null): Draft {
    if (!stop) return { ...blankStop(), lat: '', lng: '', amount: '0', extraAmount: '0' };
    const base = clone(stop);
    return { ...base, lat: String(base.lat), lng: String(base.lng), amount: String(base.amount), extraAmount: String(base.extraAmount) };
}


const SECTION = 'mb-3 rounded-xl border border-line p-3';
const SECTION_TITLE = 'cursor-pointer text-sm font-semibold';

/** 문자열 좌표 → 숫자 (빈 값·숫자 아님이면 null) */
const toCoord = (value: string) => (value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : null);

export function StopEditDialog(props: StopEditDialogProps) {
    return (
        <Modal guardEdits open={props.open} onClose={props.onClose} labelledBy="edit-heading">
            {/* Modal 은 열려 있을 때만 children 을 렌더링하므로, 열 때마다 EditForm 이 새로 만들어져 상태가 초기화됩니다. */}
            {props.stop
                ? <EditForm {...props} />
                : <StopCreateForm bias={props.bias} hasPrevious={Boolean(props.hasPrevious)} onClose={props.onClose} onSave={props.onSave} />}
        </Modal>
    );
}

function EditForm({ stop, bias, currency, hasPrevious, dayOptions, onClose, onSave }: StopEditDialogProps) {
    // useState 초기화 함수: 처음 열렸을 때 한 번만 장소 데이터를 폼 상태로 복사합니다.
    const [draft, setDraft] = useState<Draft>(() => toDraft(stop));
    const [targetDayId, setTargetDayId] = useState('');
    const incomingLeg = targetDayId && targetDayId !== dayOptions?.current
        ? Boolean(dayOptions?.days.find(day => day.id === targetDayId)?.stops.length) : hasPrevious;
    const [error, setError] = useState('');
    // 금액 입력칸 라벨에 붙일 통화 표시 (예: "JPY ¥", 기호가 코드와 같으면 코드만)
    const symbol = currencySymbol(currency);
    const unitLabel = symbol === currency ? currency : `${currency} ${symbol}`;

    /** 필드 하나를 바꾸는 헬퍼. 제네릭 K 로 key 와 value 의 타입이 서로 맞는지 컴파일 시점에 검사합니다. */
    const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft(prev => ({ ...prev, [key]: value }));

    const submit = (event: FormEvent) => {
        event.preventDefault(); // 브라우저 기본 폼 제출(페이지 이동) 방지
        const position = parseCoordinateFields(draft.lat, draft.lng);
        if (!position) {
            setError('지도 위치가 없습니다. 위의 "위치 가져오기"로 구글지도 URL이나 장소 이름을 입력하세요.');
            return;
        }
        // 문자열은 앞뒤 공백 제거, 숫자 필드는 Number 로 변환합니다.
        onSave({
            ...draft,
            timeNote: draft.timeNote.trim(), title: draft.title.trim(), query: draft.query.trim() || draft.title.trim(), duration: draft.duration.trim(),
            kind: draft.kind.trim(), fee: draft.fee.trim(), parking: draft.parking.trim(),
            note: draft.note.trim(), source: draft.source.trim(),
            ...position, amount: Number(draft.amount), extraAmount: Number(draft.extraAmount),
        }, targetDayId || undefined);
    };

    // 입력칸 공통 속성: value 와 onChange 를 한 번에 연결합니다.
    const text = (key: 'title' | 'fee' | 'source') => ({
        value: draft[key],
        onChange: (event: { target: { value: string } }) => set(key, event.target.value),
    });
    const number = (key: 'lat' | 'lng' | 'amount' | 'extraAmount') => ({
        type: 'number',
        step: 'any', // 소수점 입력 허용
        value: draft[key],
        onChange: (event: { target: { value: string } }) => set(key, event.target.value),
    });

    return (
        <form onSubmit={submit}>
            <ModalHead id="edit-heading" title={stop ? '일정 편집' : '일정 추가'} onClose={onClose} />
            <div className="px-6 py-5 max-phone:p-4">
                <PlaceLocator
                    lat={toCoord(draft.lat)}
                    lng={toCoord(draft.lng)}
                    bias={bias}
                    query={draft.query}
                    localQuery={draft.localQuery}
                    onFound={place =>
                        setDraft(prev => ({
                            ...prev,
                            lat: String(place.lat),
                            lng: String(place.lng),
                            // 이름·검색어가 비어 있을 때만 찾은 장소 정보로 채웁니다. (직접 쓴 내용은 유지)
                            title: prev.title || place.name,
                            query: prev.query || place.name || place.address,
                        }))
                    }
                />
                <Field label="장소 이름"><input required {...text('title')} /></Field>
                <Field label="카테고리">
                    <select value={placeCategoryGroup(stopCategory(draft))?.key ?? stopCategory(draft)} onChange={event => {
                        const category = event.target.value;
                        if (isPlaceCategory(category)) setDraft(previous => ({ ...previous, category, kind: placeCategoryLabel(category), icon: previous.icon ?? placeCategoryIcon(category) }));
                    }}>
                        <PlaceCategoryOptions existing={placeCategoryGroup(stopCategory(draft)) ? undefined : stopCategory(draft)} />
                    </select>
                </Field>
                <StopDaySelect options={dayOptions} value={targetDayId} onChange={setTargetDayId} />
                {incomingLeg && <Field label="이전 장소에서 오는 이동수단">
                    <select value={draft.mode} onChange={event => set('mode', event.target.value as TravelMode)}>
                        <option value="walking">도보</option><option value="transit">대중교통</option><option value="driving">자동차</option>
                    </select>
                </Field>}
                <Field label="방문 메모">
                    <textarea rows={2} value={draft.note} onChange={event => set('note', event.target.value)} />
                </Field>
                <details className={SECTION}>
                    <summary className={SECTION_TITLE}>비용·주차</summary>
                    <div className="mt-4">
                        <Field label="비용 설명"><input {...text('fee')} /></Field>
                        <Row2>
                            <Field label={`합계에 더할 기본금액 (${unitLabel})`}><input min="0" {...number('amount')} /></Field>
                            <Field label="기본금액 단위">
                                <select value={draft.unit} onChange={event => set('unit', event.target.value as CostUnit)}>
                                    <option value="adult">1인당 (인원수 곱하기)</option>
                                    <option value="vehicle">차량·전체 금액 (1회)</option>
                                </select>
                            </Field>
                        </Row2>
                        <Field label={`추가 고정비 (${unitLabel}, 인원과 무관하게 1회)`}><input min="0" {...number('extraAmount')} /></Field>
                        <Hint>식비·불확정 비용은 기본금액을 0으로 두세요. 주차비처럼 1인당 요금과 따로 붙는 정액은 추가 고정비에 넣으면 그날 합계에 더해집니다.</Hint>
                        <Field label="주차장 안내"><textarea rows={3} value={draft.parking} onChange={event => set('parking', event.target.value)} /></Field>
                    </div>
                </details>
                <details className={SECTION}>
                    <summary className={SECTION_TITLE}>추가 정보</summary>
                    <div className="mt-4">
                        {/* 영업시간을 넣으면 방문일 기준 휴무·마감 임박을 일정 카드에 알려 줍니다. */}
                        <BusinessHoursFields value={draft.businessHours} onChange={value => set('businessHours', value)} />
                        <PlaceIconPicker value={stopIconName(draft)} onChange={value => set('icon', value)} color={draft.iconColor} onColorChange={value => set('iconColor', value)} hint="아이콘과 방문 순서가 지도에 함께 표시됩니다." />
                        <Field label="공식·참고 URL"><input type="url" {...text('source')} /></Field>
                        {/* 위치 가져오기로 해결되지 않는 경우를 위한 직접 입력 */}
                        <details className="mt-1 text-xs">
                            <summary className="mb-3 cursor-pointer text-muted">좌표 직접 수정</summary>
                            <Row2>
                                <Field label="위도"><input {...number('lat')} /></Field>
                                <Field label="경도"><input {...number('lng')} /></Field>
                            </Row2>
                        </details>
                    </div>
                </details>
            </div>
            <ModalFooter>
                {error && <p className="m-0 mr-auto self-center text-xs text-danger">{error}</p>}
                <button type="button" className="btn btn-outline" onClick={onClose}>취소</button>
                <button type="submit" className="btn btn-primary">{stop ? '변경 내용 저장' : '일정 추가'}</button>
            </ModalFooter>
        </form>
    );
}
