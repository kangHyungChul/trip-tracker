import { LoadingSkeleton } from './LoadingSkeleton';
import { BookOpen, MapPinPlus } from 'lucide-react';
import { RegisteredPlacePicker } from './RegisteredPlacePicker';
import { catalogRegionOf } from '../lib/catalogRegions';
import type { CatalogPlace } from '../lib/placeCatalog';
import { Modal, ModalHead } from './Modal';
import { lazy, Suspense, type ComponentProps } from 'react';
import type { Day, Stop, Trip } from '../types';
import { addDays } from '../lib/datetime';
import { CandidateEditDialog } from './CandidateEditDialog';
import { CoordinateCorrection } from './CoordinateCorrection';
import { StopDetailDialog } from './StopDetailDialog';
import { TripInfoDialog } from './TripInfoDialog';
import { catalogCandidateView, tripStopNote } from '../lib/tripCatalog';
import { TripCatalogPlaceDialog } from './TripCatalogPlaceDialog';
import { StopWeather } from './StopWeather';
import { ExternalLink, Fact } from './common';
import { gmaps } from '../lib/links';
import { stopDestination } from '../lib/itinerary';
import { TripStorageDialog } from './TripStorageDialog';

const DayEditDialog = lazy(() => import('./DayEditDialog').then(module => ({ default: module.DayEditDialog })));
const StopEditDialog = lazy(() => import('./StopEditDialog').then(module => ({ default: module.StopEditDialog })));
const CandidateScheduleDialog = lazy(() => import('./CandidateScheduleDialog').then(module => ({ default: module.CandidateScheduleDialog })));
export type TripDialog =
    | { type: 'detail' | 'candidateDetail' | 'scheduleCandidate'; id: string }
    | { type: 'editStop' | 'editDay' | 'editCandidate'; id: string | null }
    | { type: 'info' | 'storage' | 'correction' | 'addStop' | 'pickStop' | 'addCandidate' | 'pickCandidate' };

interface Props extends Pick<ComponentProps<typeof TripStorageDialog>, 'getTrip' | 'replace' | 'saveStatus'> {
    dialog: TripDialog | null;
    onPickRegistered: () => void;
    onBackToAddMode: () => void;
    onPickCandidate: (id: string) => void;
    onAddRegistered: (place: CatalogPlace) => void;
    onAddRegisteredCandidate: (place: CatalogPlace) => void;
    openCandidatePicker: () => void;
    openCandidateMode: () => void;
    openNewCandidate: () => void;
    closeDialog: (type: TripDialog['type']) => void;
    trip: Trip;
    day: Day | null;
    visibleStops?: Stop[];
    catalog: ReadonlyMap<string, CatalogPlace>;
    catalogLoading: boolean;
    editable: boolean;
    openCandidateEdit: (id: string) => void;
    onApplyCoordinates: ComponentProps<typeof CoordinateCorrection>['onApply'];
    addCandidateToSchedule: ComponentProps<typeof CandidateScheduleDialog>['onSave'];
    openStopEdit: (id: string | null) => void;
    saveStop: ComponentProps<typeof StopEditDialog>['onSave'];
    saveDay: ComponentProps<typeof DayEditDialog>['onSave'];
    deleteDay: ComponentProps<typeof DayEditDialog>['onDelete'];
    saveCandidate: ComponentProps<typeof CandidateEditDialog>['onSave'];
    deleteCandidate: ComponentProps<typeof CandidateEditDialog>['onDelete'];
    saveInfo: ComponentProps<typeof TripInfoDialog>['onSave'];
}

export function TripDialogs({ dialog, onPickRegistered, onBackToAddMode, onPickCandidate, onAddRegistered, onAddRegisteredCandidate, openCandidatePicker, openCandidateMode, openNewCandidate, closeDialog, trip, day, visibleStops, catalog, catalogLoading, editable, openCandidateEdit,
    onApplyCoordinates, addCandidateToSchedule, openStopEdit, saveStop, saveDay, deleteDay,
    saveCandidate, deleteCandidate, saveInfo, getTrip, replace, saveStatus }: Props) {
    const detailId = dialog?.type === 'detail' ? dialog.id : null;
    const editStopId = dialog?.type === 'editStop' ? dialog.id : undefined;
    const detailCandidateId = dialog?.type === 'candidateDetail' ? dialog.id : undefined;
    const editCandidateId = dialog?.type === 'editCandidate' ? dialog.id : undefined;
    const scheduleCandidateId = dialog?.type === 'scheduleCandidate' ? dialog.id : null;
    const editDayId = dialog?.type === 'editDay' ? dialog.id : undefined;
    const firstStop = trip.days.find(item => item.stops.length)?.stops[0];
    const biasStop = day?.stops[0] ?? firstStop;
    const bias = biasStop ? { lat: biasStop.lat, lng: biasStop.lng } : null;
    const lastDated = [...trip.days].reverse().find(item => item.date);
    const nextDate = lastDated ? addDays(lastDated.date, 1) : '';
    const detailStop = visibleStops && detailId ? visibleStops.find(stop => stop.id === detailId) ?? null : null;
    const editStop = day && editStopId ? day.stops.find(stop => stop.id === editStopId) ?? null : null;
    const editCandidate = editCandidateId ? trip.candidates?.find(candidate => candidate.id === editCandidateId) ?? null : null;
    const detailCandidate = trip.candidates?.find(candidate => candidate.id === detailCandidateId);
    const schedulingItem = trip.candidates?.find(item => item.id === scheduleCandidateId);
    const schedulingPlace = schedulingItem && catalog.get(schedulingItem.id);
    const schedulingCandidate = schedulingItem && schedulingPlace ? catalogCandidateView(schedulingItem, schedulingPlace) : schedulingItem;
    const editDay = editDayId ? trip.days.find(item => item.id === editDayId) ?? null : null;
    const detailPlace = detailId ? catalog.get(detailId) : undefined;
    const editStopPlace = editStop ? catalog.get(editStop.id) : undefined;
    const editCandidatePlace = editCandidate ? catalog.get(editCandidate.id) : undefined;
    const linkedStop = (item: Stop) => Boolean(item.catalogPlaceId || item.sourceCandidateId?.startsWith('catalog-') || item.selectedCandidateId?.startsWith('catalog-'));
    const linkedCandidate = (item: { id: string; catalogPlaceId?: string }) => Boolean(item.catalogPlaceId || item.id.startsWith('catalog-'));
    const inferredRegion = firstStop && catalogRegionOf(firstStop).region;
    const baseRegion = trip.baseRegion === undefined
        ? (inferredRegion && inferredRegion !== 'other' ? { region: inferredRegion, area: '' } : undefined)
        : trip.baseRegion ?? undefined;
    return (
        <>
            {(dialog?.type === 'addStop' || dialog?.type === 'pickStop') && day && (
                <Modal open onClose={() => closeDialog(dialog.type)} labelledBy="add-stop-title" size={dialog.type === 'pickStop' ? 'wide' : 'small'}>
                    <ModalHead id="add-stop-title" title={dialog.type === 'pickStop' ? '등록된 장소 선택' : '일정에 장소 추가'} onClose={() => closeDialog(dialog.type)} />
                    {dialog.type === 'pickStop' ? (
                        <>
                            <button type="button" className="btn btn-text mx-5 mt-3" onClick={onBackToAddMode}>← 추가 방식 선택</button>
                            <RegisteredPlacePicker candidates={trip.candidates ?? []} initialRegion={baseRegion} onCatalog={onAddRegistered} onCandidate={onPickCandidate} />
                        </>
                    ) : (
                    <div className="grid gap-2 p-5">
                        <button type="button" onClick={onPickRegistered} className="flex items-start gap-3 rounded-xl border border-line p-3 text-left hover:bg-bg">
                            <BookOpen className="mt-0.5 size-5 text-green" aria-hidden="true" />
                            <span><span className="block font-semibold">등록된 장소 선택</span><span className="text-sm text-muted">장소 목록에서 찾아 이 날짜에 추가</span></span>
                        </button>
                        <button type="button" className="flex items-start gap-3 rounded-xl border border-line p-3 text-left hover:bg-bg" onClick={() => openStopEdit(null)}>
                            <MapPinPlus className="mt-0.5 size-5 text-green" aria-hidden="true" />
                            <span><span className="block font-semibold">장소 직접 등록</span><span className="text-sm text-muted">지도에서 위치를 고르거나 Google 지도 링크로 추가</span></span>
                        </button>
                    </div>)}
                </Modal>
            )}
            {(dialog?.type === 'addCandidate' || dialog?.type === 'pickCandidate') && (
                <Modal open onClose={() => closeDialog(dialog.type)} labelledBy="add-candidate-title" size={dialog.type === 'pickCandidate' ? 'wide' : 'small'}>
                    <ModalHead id="add-candidate-title" title={dialog.type === 'pickCandidate' ? '등록된 장소 선택' : '장소 후보 추가'} onClose={() => closeDialog(dialog.type)} />
                    {dialog.type === 'pickCandidate' ? <>
                        <button type="button" className="btn btn-text mx-5 mt-3" onClick={openCandidateMode}>← 추가 방식 선택</button>
                        <RegisteredPlacePicker candidates={[]} initialRegion={baseRegion} target="candidate" onCatalog={onAddRegisteredCandidate} onCandidate={() => {}} />
                    </> : <div className="grid gap-2 p-5">
                        <button type="button" className="btn btn-outline min-h-11" onClick={openCandidatePicker}><BookOpen className="size-4" />등록된 장소 선택</button>
                        <button type="button" className="btn btn-outline min-h-11" onClick={openNewCandidate}><MapPinPlus className="size-4" />장소 직접 등록</button>
                    </div>}
                </Modal>
            )}
            {dialog?.type === 'correction' && <CoordinateCorrection trip={trip} linkedPlaces={catalog} onClose={() => closeDialog('correction')} onApply={onApplyCoordinates} />}
            <Suspense fallback={<LoadingSkeleton label="편집 화면 불러오는 중" count={2} className="fixed top-4 right-4 z-50 w-56 rounded-lg border border-line bg-paper p-2 shadow-card" />}>
                {schedulingCandidate && <CandidateScheduleDialog key={schedulingCandidate.id} candidate={schedulingCandidate} days={trip.days} initialDayId={day?.id ?? ''} onClose={() => closeDialog('scheduleCandidate')} onSave={addCandidateToSchedule} />}
                {editStopId !== undefined && (!editStop || (!catalogLoading && !editStopPlace && !linkedStop(editStop))) && <StopEditDialog open stop={editStop} hasPrevious={editStopId === null ? Boolean(day?.stops.length) : (day?.stops.findIndex(stop => stop.id === editStopId) ?? -1) > 0} bias={bias} currency={trip.currency} candidates={trip.candidates ?? []} onClose={() => closeDialog('editStop')} onSave={saveStop} />}
                {editDayId !== undefined && <DayEditDialog
                    open
                    day={editDay}
                    defaultDate={nextDate}
                    onClose={() => closeDialog('editDay')}
                    onSave={saveDay}
                    onDelete={deleteDay}
                />}
            </Suspense>
            <CandidateEditDialog
                open={editCandidateId !== undefined && (!editCandidate || (!catalogLoading && !editCandidatePlace && !linkedCandidate(editCandidate)))}
                candidate={editCandidate}
                bias={bias}
                onClose={() => closeDialog('editCandidate')}
                onSave={saveCandidate}
                onDelete={deleteCandidate}
            />
            {detailStop && (detailPlace || linkedStop(detailStop) || catalogLoading)
                ? <TripCatalogPlaceDialog key={detailStop.id + ':detail'} item={{ ...detailStop, note: tripStopNote(detailStop, trip.candidates) }} place={detailPlace} linked={linkedStop(detailStop)}
                    loading={catalogLoading} scheduleDetails={<section className="grid gap-2 border-t border-line pt-3 text-sm" aria-label="일정 정보">
                        {detailStop.fee && <Fact label="일정 비용">{detailStop.fee}</Fact>}
                        <ExternalLink href={gmaps(stopDestination(detailStop), true, detailStop.mode)} className="btn btn-outline justify-self-start">일정 길찾기</ExternalLink>
                        <StopWeather stop={detailStop} date={day?.date ?? ''} timeZone={trip.timeZone} />
                    </section>} onClose={() => closeDialog('detail')} onEdit={editable ? () => openStopEdit(detailStop.id) : undefined} />
                : <StopDetailDialog stop={detailStop} date={day?.date ?? ''} timeZone={trip.timeZone} checkedAt={trip.checkedAt}
                    onClose={() => closeDialog('detail')} onEdit={detailStop && editable ? () => openStopEdit(detailStop.id) : undefined} />}
            {detailCandidate && <TripCatalogPlaceDialog key={detailCandidate.id + ':detail'} item={detailCandidate}
                place={catalog.get(detailCandidate.id)} linked={linkedCandidate(detailCandidate)} loading={catalogLoading}
                onClose={() => closeDialog('candidateDetail')} onEdit={editable ? () => openCandidateEdit(detailCandidate.id) : undefined} />}
            {editStop && (editStopPlace || linkedStop(editStop)) && <TripCatalogPlaceDialog key={editStop.id + ':edit'} edit item={{ ...editStop, note: tripStopNote(editStop, trip.candidates) }}
                linkedCandidates={trip.candidates?.filter(candidate => editStop.candidateIds?.includes(candidate.id))} place={editStopPlace} hasPrevious={(day?.stops.findIndex(item => item.id === editStop.id) ?? -1) > 0}
                onClose={() => closeDialog('editStop')} onSave={settings => saveStop({
                    ...editStop, ...settings, mode: settings.mode ?? editStop.mode,
                    transport: settings.mode && settings.mode !== editStop.mode ? undefined : editStop.transport,
                    catalogPlaceId: editStop.catalogPlaceId ?? (!editStop.selectedCandidateId ? editStopPlace?.id : undefined),
                })} />}
            {editCandidate && (editCandidatePlace || linkedCandidate(editCandidate)) && <TripCatalogPlaceDialog key={editCandidate.id + ':edit'}
                edit item={editCandidate} place={editCandidatePlace} onClose={() => closeDialog('editCandidate')}
                onSave={({ note, catalogIcon, catalogIconColor }) => saveCandidate({
                    ...editCandidate, note, catalogIcon, catalogIconColor, catalogPlaceId: editCandidatePlace?.id ?? editCandidate.catalogPlaceId,
                })} onDelete={() => deleteCandidate(editCandidate.id)} />}
            {catalogLoading && ((editStop && !linkedStop(editStop)) || (editCandidate && !linkedCandidate(editCandidate))) && (
                <Modal open onClose={() => closeDialog(editStop ? 'editStop' : 'editCandidate')} labelledBy="trip-catalog-loading">
                    <ModalHead id="trip-catalog-loading" title="장소 정보 확인 중" onClose={() => closeDialog(editStop ? 'editStop' : 'editCandidate')} />
                    <LoadingSkeleton className="p-5" label="등록된 장소 정보 불러오는 중" />
                </Modal>
            )}
            <TripInfoDialog
                open={dialog?.type === 'info'}
                info={{ title: trip.title, companion: trip.companion, tagline: trip.tagline, highlight: trip.highlight, highlightSub: trip.highlightSub, currency: trip.currency, notes: trip.notes, timeZone: trip.timeZone, baseRegion: trip.baseRegion }}
                onClose={() => closeDialog('info')}
                onSave={saveInfo}
            />
            <TripStorageDialog
                open={dialog?.type === 'storage'}
                onClose={() => closeDialog('storage')}
                getTrip={getTrip}
                replace={replace}
                saveStatus={saveStatus}
            />
        </>
    );
}
