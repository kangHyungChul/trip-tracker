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
import { TripStorageDialog } from './TripStorageDialog';

const DayEditDialog = lazy(() => import('./DayEditDialog').then(module => ({ default: module.DayEditDialog })));
const StopEditDialog = lazy(() => import('./StopEditDialog').then(module => ({ default: module.StopEditDialog })));
const CandidateScheduleDialog = lazy(() => import('./CandidateScheduleDialog').then(module => ({ default: module.CandidateScheduleDialog })));
export type TripDialog =
    | { type: 'detail' | 'scheduleCandidate'; id: string }
    | { type: 'editStop' | 'editDay' | 'editCandidate'; id: string | null }
    | { type: 'info' | 'storage' | 'correction' | 'addStop' | 'pickStop' };

interface Props extends Pick<ComponentProps<typeof TripStorageDialog>, 'getTrip' | 'replace' | 'saveStatus'> {
    dialog: TripDialog | null;
    onPickRegistered: () => void;
    onBackToAddMode: () => void;
    onPickCandidate: (id: string) => void;
    onAddRegistered: (place: CatalogPlace) => void;
    closeDialog: (type: TripDialog['type']) => void;
    trip: Trip;
    day: Day | null;
    visibleStops?: Stop[];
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

export function TripDialogs({ dialog, onPickRegistered, onBackToAddMode, onPickCandidate, onAddRegistered, closeDialog, trip, day, visibleStops,
    onApplyCoordinates, addCandidateToSchedule, openStopEdit, saveStop, saveDay, deleteDay,
    saveCandidate, deleteCandidate, saveInfo, getTrip, replace, saveStatus }: Props) {
    const detailId = dialog?.type === 'detail' ? dialog.id : null;
    const editStopId = dialog?.type === 'editStop' ? dialog.id : undefined;
    const editCandidateId = dialog?.type === 'editCandidate' ? dialog.id : undefined;
    const scheduleCandidateId = dialog?.type === 'scheduleCandidate' ? dialog.id : null;
    const editDayId = dialog?.type === 'editDay' ? dialog.id : undefined;
    const firstStop = day?.stops[0] ?? trip.days.find(item => item.stops.length)?.stops[0];
    const bias = firstStop ? { lat: firstStop.lat, lng: firstStop.lng } : null;
    const lastDated = [...trip.days].reverse().find(item => item.date);
    const nextDate = lastDated ? addDays(lastDated.date, 1) : '';
    const detailStop = visibleStops && detailId ? visibleStops.find(stop => stop.id === detailId) ?? null : null;
    const editStop = day && editStopId ? day.stops.find(stop => stop.id === editStopId) ?? null : null;
    const editCandidate = editCandidateId ? trip.candidates?.find(candidate => candidate.id === editCandidateId) ?? null : null;
    const schedulingCandidate = trip.candidates?.find(item => item.id === scheduleCandidateId);
    const editDay = editDayId ? trip.days.find(item => item.id === editDayId) ?? null : null;
    const firstStop = trip.days.find(item => item.stops.length)?.stops[0];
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
            {dialog?.type === 'correction' && <CoordinateCorrection trip={trip} onClose={() => closeDialog('correction')} onApply={onApplyCoordinates} />}
            <Suspense fallback={<LoadingSkeleton label="편집 화면 불러오는 중" count={2} className="fixed top-4 right-4 z-50 w-56 rounded-lg border border-line bg-paper p-2 shadow-card" />}>
                {schedulingCandidate && <CandidateScheduleDialog key={schedulingCandidate.id} candidate={schedulingCandidate} days={trip.days} initialDayId={day?.id ?? ''} onClose={() => closeDialog('scheduleCandidate')} onSave={addCandidateToSchedule} />}
                {editStopId !== undefined && <StopEditDialog open stop={editStop} hasPrevious={editStopId === null ? Boolean(day?.stops.length) : (day?.stops.findIndex(stop => stop.id === editStopId) ?? -1) > 0} bias={bias} currency={trip.currency} candidates={trip.candidates ?? []} onClose={() => closeDialog('editStop')} onSave={saveStop} />}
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
                open={editCandidateId !== undefined}
                candidate={editCandidate}
                bias={bias}
                onClose={() => closeDialog('editCandidate')}
                onSave={saveCandidate}
                onDelete={deleteCandidate}
            />
            <StopDetailDialog stop={detailStop} date={day?.date ?? ''} timeZone={trip.timeZone} checkedAt={trip.checkedAt} onClose={() => closeDialog('detail')} />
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
