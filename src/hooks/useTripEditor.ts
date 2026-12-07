// 여행 화면의 데이터 변경 동작 모음 (저장·삭제 + 확인창·안내 문구).
// 화면 상태(선택·탭·검색)는 TripPage 가 갖고, 바꿔야 할 때만 ui 콜백으로 알려 줍니다.

import { applyCoordinateChanges } from '../components/CoordinateCorrection';
import type { DayFields } from '../components/DayEditDialog';
import type { TripDialog } from '../components/TripDialogs';
import type { TripInfo } from '../components/TripInfoDialog';
import { shortDate } from '../lib/datetime';
import { errorMessage } from '../lib/errors';
import type { ScheduleCandidateInput } from '../lib/itinerary';
import { createCatalogCandidate, scheduleCatalogPlace, type CatalogPlace } from '../lib/placeCatalog';
import { createTripActions, type TripActionResult } from '../lib/tripActions';
import type { Candidate, Day, Stop, Trip } from '../types';
import { useConfirm } from './useConfirm';
import { useToast } from './useToast';
import { useEffect, useRef } from 'react';

export interface TripEditorUi {
    /** 목록·지도에서 이 항목을 선택 */
    select: (id: string) => void;
    /** 이 항목이 선택돼 있으면 선택 해제 (삭제했을 때) */
    deselect: (id: string) => void;
    close: (type: TripDialog['type']) => void;
    selectDay: (id: string) => void;
    /** 다른 날짜에 추가한 일정을 보여 주기: 그 날짜·일정 탭으로 이동 */
    showStop: (dayId: string, stopId: string) => void;
    /** 검색어·순서 편집 해제 */
    resetList: () => void;
}

export function useTripEditor({ trip, day, getTrip, commit, update, ui }: {
    trip: Trip;
    day: Day | null;
    getTrip: () => Trip;
    commit: (trip: Trip) => void;
    update: (recipe: (trip: Trip) => Trip) => void;
    ui: TripEditorUi;
}) {
    const toast = useToast();
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);
    const confirm = useConfirm();
    const actions = createTripActions({ getTrip, commit, update });
    function report<T>(result: TripActionResult<T>): T | undefined {
        if (result.ok) return result.value;
        toast(result.error);
    }
    const commitValidated = (next: Trip) => report(actions.save(next)) !== undefined;

    return {
        setTravelers: actions.setTravelers,
        toggleDone: (id: string, done: boolean) => day && actions.toggleDone(day.id, id, done),
        reorderStops: (stops: Stop[]) => day && actions.reorderStops(day.id, stops),

        deleteStop(id: string) {
            const currentDay = getTrip().days.find(item => item.id === day?.id);
            const index = currentDay?.stops.findIndex(stop => stop.id === id) ?? -1;
            if (!currentDay || index < 0) return;
            const stop = currentDay.stops[index];
            actions.deleteStop(currentDay.id, id);
            ui.deselect(id);
            toast('일정에서 장소를 삭제했습니다.', { label: '실행 취소', run: () => {
                if (!mounted.current) { toast('여행 화면에서 실행을 취소할 수 있습니다.'); return; }
                if (report(actions.restoreStop(currentDay.id, stop, index, currentDay.stops[index - 1]?.id, currentDay.stops[index + 1]?.id))) {
                    toast('장소를 일정에 복원했습니다.');
                }
            } });
        },

        /** 장소 편집 저장. id 가 없으면 새 장소로 이 날짜 끝에 추가합니다. */
        saveStop(input: Omit<Stop, 'id'> & { id?: string }, targetDayId?: string) {
            if (!day) return;
            const stop = report(actions.saveStop(day.id, input, targetDayId));
            if (!stop) return;
            ui.select(stop.id);
            ui.close('editStop');
            if (targetDayId && targetDayId !== day.id) {
                ui.showStop(targetDayId, stop.id);
                toast('다른 날로 옮겼습니다. 변경된 구간의 이동수단을 확인해 주세요.');
                return;
            }
            toast(input.id ? '일정 변경 내용을 저장했습니다.' : '일정을 추가했습니다.');
        },

        /** 새 장소 후보는 여행 공통 목록에 추가합니다. */
        saveCandidate(input: Omit<Candidate, 'id'> & { id?: string }) {
            const candidate = report(actions.saveCandidate(input));
            if (!candidate) return;
            ui.select(candidate.id);
            ui.close('editCandidate');
            toast((input.id ? '후보 변경 내용을 저장했습니다.' : '후보를 추가했습니다.') + (candidate.lat === null ? ' 위치를 지정하면 지도에서도 볼 수 있습니다.' : ''));
        },

        async deleteCandidate(id: string) {
            const name = trip.candidates?.find(candidate => candidate.id === id)?.name ?? '이 후보';
            if (!(await confirm({ title: `'${name}' 후보를 삭제할까요?`, message: '후보함에서 삭제됩니다. 이미 추가한 일정은 유지됩니다.', confirmLabel: '삭제', danger: true }))) return;
            actions.deleteCandidate(id);
            ui.close('editCandidate');
            ui.deselect(id);
        },

        addRegisteredStop(place: CatalogPlace) {
            if (!day) return;
            try {
                const result = scheduleCatalogPlace(getTrip(), place, day.id);
                if (!commitValidated(result.trip)) return;
                ui.close('pickStop');
                ui.select(result.stop.id);
                ui.resetList();
                toast('일정에 장소를 추가했습니다.');
            } catch (error) {
                toast(errorMessage(error, '장소를 추가하지 못했습니다.'));
            }
        },

        addRegisteredCandidate(place: CatalogPlace) {
            const candidate = report(actions.saveCandidate(createCatalogCandidate(getTrip(), place)));
            if (!candidate) return;
            ui.close('pickCandidate');
            ui.select(candidate.id);
            toast('등록된 장소를 후보에 담았습니다.');
        },

        addCandidateToSchedule(input: ScheduleCandidateInput) {
            const result = report(actions.addCandidate(input));
            if (!result) return;
            ui.close('scheduleCandidate');
            ui.showStop(result.dayId, result.stopId);
            toast('선택한 위치에 일정을 추가했습니다.');
        },

        /** 날짜 저장. dayId 가 없으면 새 날짜를 맨 뒤에 추가하고 그 날짜로 이동합니다. */
        saveDay(dayId: string | null | undefined, fields: DayFields) {
            const targetId = report(actions.saveDay(dayId, fields));
            if (!targetId) return;
            ui.close('editDay');
            ui.selectDay(targetId);
            toast(dayId ? '날짜 정보를 저장했습니다.' : '새 날짜를 추가했습니다. ‘장소 추가’로 일정을 채우세요.');
        },

        async deleteDay(target: Day) {
            const ok = await confirm({
                title: `'${target.title || shortDate(target.date) || '이 날짜'}'을(를) 삭제할까요?`,
                message: `이 날짜의 일정 ${target.stops.length}곳도 함께 삭제됩니다. 여행 공통 후보함은 유지됩니다.`,
                confirmLabel: '날짜 삭제',
                danger: true,
            });
            if (!ok) return;
            const nextDayId = actions.deleteDay(target.id);
            ui.close('editDay');
            ui.selectDay(nextDayId);
            toast('날짜를 삭제했습니다.');
        },

        saveInfo(info: TripInfo) {
            if (commitValidated({ ...getTrip(), ...info })) ui.close('info');
        },

        applyCoordinates(changes: Parameters<typeof applyCoordinateChanges>[1]) {
            const result = applyCoordinateChanges(getTrip(), changes);
            if (result.applied && !commitValidated(result.trip)) return;
            ui.close('correction');
            toast(`${result.applied}개 좌표를 저장했습니다.${result.applied < changes.length ? ' 조회 후 수정된 위치는 다시 조회해 주세요.' : ''}`);
        },
    };
}

export type TripEditor = ReturnType<typeof useTripEditor>;
