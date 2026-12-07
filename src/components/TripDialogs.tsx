import { LoadingSkeleton } from './LoadingSkeleton';
import { MapPinPlus } from 'lucide-react';
import { RegisteredPlacePicker } from './RegisteredPlacePicker';
import { catalogRegionOf } from '../lib/catalogRegions';
import type { CatalogPlace } from '../lib/placeCatalog';
import type { TripEditor } from '../hooks/useTripEditor';
import { TripCollaboratorsDialog } from './TripCollaboratorsDialog';
import { Modal, ModalFooter, ModalHead } from './Modal';
import { lazy, Suspense, type ComponentProps, type ReactNode } from 'react';
import type { Day, Stop, Trip } from '../types';
import { addDays } from '../lib/datetime';
import { CandidateEditDialog } from './CandidateEditDialog';
import { CoordinateCorrection } from './CoordinateCorrection';
import { StopDetailDialog } from './StopDetailDialog';
import { TripInfoDialog, tripInfoOf } from './TripInfoDialog';
import { catalogCandidateView, tripStopNote } from '../lib/tripCatalog';
import { TripCatalogPlaceDialog } from './TripCatalogPlaceDialog';
import { StopWeather } from './StopWeather';
import { ExternalLink, Fact } from './common';
import { gmaps } from '../lib/links';
import { stopDestination } from '../lib/itinerary';
import { TripOverviewDialog } from './TripOverviewDialog';
import { TripStorageDialog } from './TripStorageDialog';

const DayEditDialog = lazy(() => import('./DayEditDialog').then(module => ({ default: module.DayEditDialog })));
const StopEditDialog = lazy(() => import('./StopEditDialog').then(module => ({ default: module.StopEditDialog })));
const CandidateScheduleDialog = lazy(() => import('./CandidateScheduleDialog').then(module => ({ default: module.CandidateScheduleDialog })));
export type TripDialog =
    | { type: 'detail' | 'candidateDetail' | 'scheduleCandidate'; id: string }
    | { type: 'editStop' | 'editDay' | 'editCandidate'; id: string | null }
    | { type: 'info' | 'storage' | 'correction' | 'sharing' | 'pickStop' | 'pickCandidate' | 'overview' };

interface Props extends Pick<ComponentProps<typeof TripStorageDialog>, 'getTrip' | 'replace' | 'saveStatus'> {
    onOverviewDay: (id: string) => void;
    dialog: TripDialog | null;
    open: (dialog: TripDialog) => void;
    close: (type: TripDialog['type']) => void;
    trip: Trip;
    day: Day | null;
    visibleStops?: Stop[];
    catalog: ReadonlyMap<string, CatalogPlace>;
    catalogLoading: boolean;
    editable: boolean;
    owner: boolean;
    editor: TripEditor;
}

/** 여행 화면의 모든 모달. 보기 전용 사용자에게는 상세 보기만 엽니다. */
export function TripDialogs({ dialog: requested, open, close: closeDialog, trip, day, visibleStops, catalog, catalogLoading, editable, owner, editor, getTrip, replace, saveStatus, onOverviewDay }: Props) {
    const dialog = editable || requested?.type === 'detail' || requested?.type === 'candidateDetail' || requested?.type === 'overview' ? requested : null;
    const openStopEdit = (id: string | null) => open({ type: 'editStop', id });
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
    const dayOptions = day && editStop ? { current: day.id, days: trip.days } : undefined;
    const editCandidate = editCandidateId ? trip.candidates?.find(candidate => candidate.id === editCandidateId) ?? null : null;
    const detailCandidate = trip.candidates?.find(candidate => candidate.id === detailCandidateId);
    const schedulingItem = trip.candidates?.find(item => item.id === scheduleCandidateId);
    const schedulingPlace = schedulingItem && catalog.get(schedulingItem.id);
    const schedulingCandidate = schedulingItem && schedulingPlace ? catalogCandidateView(schedulingItem, schedulingPlace) : schedulingItem;
    const editDay = editDayId ? trip.days.find(item => item.id === editDayId) ?? null : null;
    const detailPlace = detailId ? catalog.get(detailId) : undefined;
    const editStopPlace = editStop ? catalog.get(editStop.id) : undefined;
    const editCandidatePlace = editCandidate ? catalog.get(editCandidate.id) : undefined;
    const linkedStop = (item: Stop) => Boolean(item.catalogPlaceId || item.sourceCandidateId?.startsWith('catalog-'));
    const linkedCandidate = (item: { id: string; catalogPlaceId?: string }) => Boolean(item.catalogPlaceId || item.id.startsWith('catalog-'));
    const inferredRegion = firstStop && catalogRegionOf(firstStop).region;
    const baseRegion = trip.baseRegion === undefined
        ? (inferredRegion && inferredRegion !== 'other' ? { region: inferredRegion, area: '' } : undefined)
        : trip.baseRegion ?? undefined;
    return (
        <>
            {dialog?.type === 'pickStop' && day && (
                <PlacePickerModal id="add-stop-title" title="일정에 장소 추가" subtitle={day.title} onClose={() => closeDialog('pickStop')} onRegister={() => openStopEdit(null)}>
                    <RegisteredPlacePicker candidates={trip.candidates ?? []} initialRegion={baseRegion} onCatalog={editor.addRegisteredStop} onCandidate={id => open({ type: 'scheduleCandidate', id })} />
                </PlacePickerModal>
            )}
            {dialog?.type === 'pickCandidate' && (
                <PlacePickerModal id="add-candidate-title" title="장소 후보 추가" subtitle="여행 전체에서 함께 쓰는 후보" onClose={() => closeDialog('pickCandidate')} onRegister={() => open({ type: 'editCandidate', id: null })}>
                    <RegisteredPlacePicker candidates={[]} initialRegion={baseRegion} target="candidate" onCatalog={editor.addRegisteredCandidate} onCandidate={() => {}} />
                </PlacePickerModal>
            )}
            {dialog?.type === 'correction' && <CoordinateCorrection trip={trip} linkedPlaces={catalog} onClose={() => closeDialog('correction')} onApply={editor.applyCoordinates} />}
            {dialog?.type === 'sharing' && owner && <TripCollaboratorsDialog id={trip.id} onClose={() => closeDialog('sharing')} />}
            <Suspense fallback={<LoadingSkeleton label="편집 화면 불러오는 중" count={2} className="fixed top-4 right-4 z-50 w-56 rounded-lg border border-line bg-paper p-2 shadow-pop" />}>
                {schedulingCandidate && <CandidateScheduleDialog key={schedulingCandidate.id} candidate={schedulingCandidate} days={trip.days} initialDayId={day?.id ?? ''} onClose={() => closeDialog('scheduleCandidate')} onSave={editor.addCandidateToSchedule} />}
                {editStopId !== undefined && (!editStop || (!catalogLoading && !editStopPlace && !linkedStop(editStop))) && <StopEditDialog open stop={editStop} dayOptions={dayOptions} hasPrevious={editStopId === null ? Boolean(day?.stops.length) : (day?.stops.findIndex(stop => stop.id === editStopId) ?? -1) > 0} bias={bias} currency={trip.currency} onClose={() => closeDialog('editStop')} onSave={editor.saveStop} />}
                {editDayId !== undefined && <DayEditDialog
                    open
                    day={editDay}
                    defaultDate={nextDate}
                    onClose={() => closeDialog('editDay')}
                    onSave={fields => editor.saveDay(editDayId, fields)}
                    onDelete={() => editDay && editor.deleteDay(editDay)}
                />}
            </Suspense>
            <CandidateEditDialog
                open={editCandidateId !== undefined && (!editCandidate || (!catalogLoading && !editCandidatePlace && !linkedCandidate(editCandidate)))}
                candidate={editCandidate}
                bias={bias}
                onClose={() => closeDialog('editCandidate')}
                onSave={editor.saveCandidate}
                onDelete={editor.deleteCandidate}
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
                onClose={() => closeDialog('candidateDetail')} onEdit={editable ? () => open({ type: 'editCandidate', id: detailCandidate.id }) : undefined} />}
            {editStop && (editStopPlace || linkedStop(editStop)) && <TripCatalogPlaceDialog key={editStop.id + ':edit'} edit item={{ ...editStop, note: tripStopNote(editStop, trip.candidates) }}
                place={editStopPlace} dayOptions={dayOptions} hasPrevious={(day?.stops.findIndex(item => item.id === editStop.id) ?? -1) > 0}
                onClose={() => closeDialog('editStop')} onSave={(settings, targetDayId) => editor.saveStop({
                    ...editStop, ...settings, mode: settings.mode ?? editStop.mode,
                    transport: settings.mode && settings.mode !== editStop.mode ? undefined : editStop.transport,
                    catalogPlaceId: editStop.catalogPlaceId ?? editStopPlace?.id,
                }, targetDayId)} />}
            {editCandidate && (editCandidatePlace || linkedCandidate(editCandidate)) && <TripCatalogPlaceDialog key={editCandidate.id + ':edit'}
                edit item={editCandidate} place={editCandidatePlace} onClose={() => closeDialog('editCandidate')}
                onSave={({ note, catalogIcon, catalogIconColor }) => editor.saveCandidate({
                    ...editCandidate, note, catalogIcon, catalogIconColor, catalogPlaceId: editCandidatePlace?.id ?? editCandidate.catalogPlaceId,
                })} onDelete={() => void editor.deleteCandidate(editCandidate.id)} />}
            {catalogLoading && ((editStop && !linkedStop(editStop)) || (editCandidate && !linkedCandidate(editCandidate))) && (
                <Modal open onClose={() => closeDialog(editStop ? 'editStop' : 'editCandidate')} labelledBy="trip-catalog-loading">
                    <ModalHead id="trip-catalog-loading" title="장소 정보 확인 중" onClose={() => closeDialog(editStop ? 'editStop' : 'editCandidate')} />
                    <LoadingSkeleton className="p-5" label="등록된 장소 정보 불러오는 중" />
                </Modal>
            )}
            <TripInfoDialog
                open={dialog?.type === 'info'}
                info={tripInfoOf(trip)}
                onClose={() => closeDialog('info')}
                onSave={editor.saveInfo}
            />
            {dialog?.type === 'overview' && <TripOverviewDialog trip={trip} onClose={() => closeDialog('overview')} onDay={id => { closeDialog('overview'); onOverviewDay(id); }} />}
            <TripStorageDialog
                open={dialog?.type === 'storage'}
                onClose={() => closeDialog('storage')}
                getTrip={getTrip}
                replace={replace}
                saveStatus={saveStatus}
                onCorrect={() => open({ type: 'correction' })}
            />
        </>
    );
}

/** 등록 장소 고르기 창: 목록 + "찾는 장소가 없으면 직접 등록" (일정·후보 공통) */
function PlacePickerModal({ id, title, subtitle, onClose, onRegister, children }: {
    id: string; title: string; subtitle: string; onClose: () => void; onRegister: () => void; children: ReactNode;
}) {
    return <Modal open onClose={onClose} labelledBy={id} size="wide">
        <ModalHead id={id} title={title} subtitle={subtitle} onClose={onClose} />
        {children}
        <ModalFooter>
            <p className="mr-auto text-sm text-muted">찾는 장소가 목록에 없나요?</p>
            <button type="button" className="btn btn-outline" onClick={onRegister}><MapPinPlus className="size-4" />직접 등록</button>
        </ModalFooter>
    </Modal>;
}
