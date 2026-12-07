import { StopDaySelect, type StopDayOptions } from './StopDaySelect';
import { useState, type FormEvent, type ReactNode } from 'react';
import type { Candidate, CatalogPlaceOverrides, Stop, TravelMode } from '../types';
import { catalogPlaceMarker, type CatalogPlace } from '../lib/placeCatalog';
import { modeLabels } from '../lib/planning';
import { Modal, ModalFooter, ModalHead } from './Modal';
import { CatalogPlaceDetail } from './CatalogPlaceDetail';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';
import { placeCategoryLabel } from '../lib/placeCategories';
import { PlaceIconPicker } from './PlaceIconPicker';
import { LoadingSkeleton } from './LoadingSkeleton';
import type { StopIcon } from '../lib/stopIcons';
import { stopIconName } from './StopIcon';
import { ExternalLink, SourceLink } from './common';
import { gmaps } from '../lib/links';

type TripPlaceSettings = Pick<CatalogPlaceOverrides, 'catalogIcon' | 'catalogIconColor'> & { note: string; mode?: TravelMode };

export function TripCatalogPlaceDialog({ item, place, loading, linked, edit, hasPrevious, dayOptions, scheduleDetails, onClose, onEdit, onSave, onDelete }: {
    item: Candidate | Stop;
    place?: CatalogPlace;
    loading?: boolean;
    linked?: boolean;
    edit?: boolean;
    hasPrevious?: boolean;
    dayOptions?: StopDayOptions;
    scheduleDetails?: ReactNode;
    onClose: () => void;
    onEdit?: () => void;
    onSave?: (settings: TripPlaceSettings, targetDayId?: string) => void;
    onDelete?: () => void;
}) {
    const title = place?.name ?? ('title' in item ? item.title : item.name);
    const marker = place ? catalogPlaceMarker(place) : undefined;
    return <Modal open onClose={onClose} labelledBy="trip-catalog-place-heading">
        <ModalHead id="trip-catalog-place-heading" title={edit ? '여행에서 편집' : title}
            icon={edit ? undefined : <PlaceCategoryIcon {...(marker ?? { category: 'title' in item ? stopIconName(item) : item.catalogIcon ?? item.category, color: item.iconColor })} />}
            subtitle={edit ? title : place ? [placeCategoryLabel(place.category), place.local_name].filter(Boolean).join(' · ') : undefined} onClose={onClose} />
        {edit && onSave ? <TripPlaceSettingsForm item={item} marker={marker} hasPrevious={hasPrevious} dayOptions={dayOptions}
            onSave={onSave} onClose={onClose} onDelete={onDelete} /> :
            <>
                <div className="grid gap-4 p-5">
                    {place ? <CatalogPlaceDetail place={place} />
                        : loading ? <LoadingSkeleton label="공개 장소 정보 불러오는 중" />
                        : linked ? <p className="text-sm text-muted">공개 장소 정보를 가져오지 못했습니다. 여행에 저장된 이름과 메모를 표시합니다.</p>
                        : !('title' in item) && <div className="grid gap-2 text-sm text-muted">
                            {item.kind && <p>{item.kind}</p>}{item.hours && <p>{item.hours}</p>}
                            {item.menu && <p>{item.menu}</p>}{item.budget && <p>{item.budget}</p>}{item.parking && <p>{item.parking}</p>}
                            <div className="mt-1 flex flex-wrap gap-2">
                                <ExternalLink href={gmaps(item.query, true, 'walking')} className="navlink">도보 길찾기</ExternalLink>
                                {item.localQuery && <ExternalLink href={gmaps(item.localQuery)} className="navlink">현지어로 검색</ExternalLink>}
                                <SourceLink url={item.source} label="정보 원문" className="navlink" />
                            </div>
                        </div>}
                    {scheduleDetails}
                    {item.note && <section className="rounded-lg bg-bg p-3 text-sm">
                        <h3 className="mb-1 font-semibold">여행 메모</h3><p className="whitespace-pre-wrap wrap-anywhere">{item.note}</p>
                    </section>}
                </div>
                {onEdit && !loading && <ModalFooter><button type="button" className="btn btn-outline min-h-10" onClick={onEdit}>편집</button></ModalFooter>}
            </>}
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
    const defaultIcon = marker?.category ?? ('title' in item ? stopIconName(item) : item.category);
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
