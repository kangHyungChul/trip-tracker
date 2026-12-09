import { placeCategoryIcon } from '../lib/placeCategories';
import { StopDaySelect, type StopDayOptions } from './StopDaySelect';
import { useState, type FormEvent } from 'react';
import type { Candidate, CatalogPlaceOverrides, Stop, TravelMode } from '../types';
import { catalogPlaceMarker, type CatalogPlace } from '../lib/placeCatalog';
import { modeLabels } from '../lib/planning';
import { Modal, ModalFooter, ModalHead } from './Modal';
import { PlaceIconPicker } from './PlaceIconPicker';
import type { StopIcon } from '../lib/stopIcons';
import { stopIconName } from './StopIcon';

type TripPlaceSettings = Pick<CatalogPlaceOverrides, 'catalogIcon' | 'catalogIconColor'> & { note: string; mode?: TravelMode };

/** 등록 장소에서 가져온 일정·후보의 여행 전용 설정 편집 (메모·날짜·이동수단·지도 아이콘). 보기는 장소 상세 패널에서 합니다. */
export function TripCatalogPlaceDialog({ item, place, hasPrevious, dayOptions, onClose, onSave, onDelete }: {
    item: Candidate | Stop;
    place?: CatalogPlace;
    hasPrevious?: boolean;
    dayOptions?: StopDayOptions;
    onClose: () => void;
    onSave: (settings: TripPlaceSettings, targetDayId?: string) => void;
    onDelete?: () => void;
}) {
    const title = place?.name ?? ('title' in item ? item.title : item.name);
    const marker = place ? catalogPlaceMarker(place) : undefined;
    return <Modal open onClose={onClose} labelledBy="trip-catalog-place-heading">
        <ModalHead id="trip-catalog-place-heading" title="여행에서 편집" subtitle={title} onClose={onClose} />
        <TripPlaceSettingsForm item={item} marker={marker} hasPrevious={hasPrevious} dayOptions={dayOptions}
            onSave={onSave} onClose={onClose} onDelete={onDelete} />
    </Modal>;
}

function TripPlaceSettingsForm({ item, marker, hasPrevious, dayOptions, onSave, onClose, onDelete }: {
    item: Candidate | Stop;
    marker?: ReturnType<typeof catalogPlaceMarker>;
    hasPrevious?: boolean;
    dayOptions?: StopDayOptions;
    onSave: (settings: TripPlaceSettings, targetDayId?: string) => void;
    onClose: () => void;
    onDelete?: () => void;
}) {
    const [note, setNote] = useState(item.note ?? '');
    const [icon, setIcon] = useState<StopIcon | undefined>(item.catalogIcon);
    const [color, setColor] = useState(item.catalogIconColor);
    const [mode, setMode] = useState('mode' in item ? item.mode : undefined);
    const [targetDayId, setTargetDayId] = useState('');
    const incomingLeg = targetDayId && targetDayId !== dayOptions?.current
        ? Boolean(dayOptions?.days.find(day => day.id === targetDayId)?.stops.length) : hasPrevious;
    const defaultIcon = marker?.category ?? ('title' in item ? stopIconName(item) : placeCategoryIcon(item.category));
    function submit(event: FormEvent) {
        event.preventDefault();
        onSave({ note: note.trim(), catalogIcon: icon, catalogIconColor: color, mode }, targetDayId || undefined);
    }
    return <form onSubmit={submit}>
        <div className="grid gap-4 p-5">
            <label className="field">여행 메모
                <textarea maxLength={3000} rows={3} value={note} onChange={event => setNote(event.target.value)} />
            </label>
            <StopDaySelect options={dayOptions} value={targetDayId} onChange={setTargetDayId} />
            {incomingLeg && mode && <label className="field">이전 장소에서 이동수단
                <select value={mode} onChange={event => setMode(event.target.value as TravelMode)}>
                    {Object.entries(modeLabels).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
                </select>
            </label>}
            <details>
                <summary className="cursor-pointer font-semibold">지도 아이콘·색상</summary>
                <div className="mt-3">
                    <PlaceIconPicker value={icon ?? defaultIcon} color={color ?? marker?.color ?? item.iconColor}
                        onChange={setIcon} onColorChange={setColor} onColorReset={() => setColor(undefined)} />
                    <button type="button" className="btn btn-outline" onClick={() => { setIcon(undefined); setColor(undefined); }}>등록 장소 아이콘 사용</button>
                </div>
            </details>
        </div>
        <ModalFooter>
            {onDelete && <button type="button" className="btn btn-text mr-auto text-danger" onClick={onDelete}>후보 삭제</button>}
            <button type="button" className="btn btn-outline" onClick={onClose}>취소</button>
            <button type="submit" className="btn btn-primary">저장</button>
        </ModalFooter>
    </form>;
}
