// 여행 화면에서 날짜, 지도 선택과 편집 흐름을 조정합니다.

import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, ArrowLeft, Check, Cloud, Ellipsis, Plus, Settings, TriangleAlert, Users } from 'lucide-react';
import { MemberNavigationLinks } from '../components/MemberNavigation';
import { AppHeader, headerButton, headerIconButton } from '../components/AppHeader';
import type { SheetHeights, SheetSnap } from '../components/BottomSheet';
import type { DayFields } from '../components/DayEditDialog';
import { DesktopPlannerLayout, PhonePlannerLayout, RegularPlannerLayout } from '../components/PlannerLayouts';
import { DayTabs } from '../components/DayTabs';
import { PlannerHeading } from '../components/PlannerHeading';
import { currentCandidateId, type ScheduleCandidateInput } from '../lib/itinerary';
import { CandidateList } from '../components/CandidateList';
import { ScheduleList } from '../components/ScheduleList';
import { DayInfoPanel } from '../components/DayInfoPanel';
import { TripListSection } from '../components/TripListSection';
import { PlaceCategoryChips } from '../components/PlaceCategoryChips';
import { applyCoordinateChanges } from '../components/CoordinateCorrection';
import { useTripCatalog } from '../hooks/useTripCatalog';
import { catalogCandidateView, catalogStopView, tripStopNote } from '../lib/tripCatalog';
import { effectiveStop } from '../lib/planning';
import type { TripInfo } from '../components/TripInfoDialog';
import { TripMap, type FocusRequest } from '../components/TripMap';
import { TripCollaboratorsDialog } from '../components/TripCollaboratorsDialog';
import { useTripPermission } from '../hooks/useTripPermission';
import { exportTrip } from '../lib/backup';
import { TripDialogs, type TripDialog } from '../components/TripDialogs';
import { shortDate } from '../lib/datetime';
import { createCatalogCandidate, scheduleCatalogPlace, type CatalogPlace } from '../lib/placeCatalog';
import { useTripListFilter } from '../hooks/useTripListFilter';
import { useRouteCalculation } from '../hooks/useRouteCalculation';
import { lastDayKey, readItem, writeItem } from '../lib/storage';
import { formatDateRange } from '../lib/tripSummary';
import { requestConflictPrompt } from '../lib/sync';
import { useAutoLocateCandidates } from '../hooks/useAutoLocateCandidates';
import { useConfirm } from '../hooks/useConfirm';
import { useMapsReady } from '../hooks/useMaps';
import { PHONE_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { useToast } from '../hooks/useToast';
import { createTripActions, type TripActionResult } from '../lib/tripActions';
import { useTrip } from '../hooks/useTrip';
import type { Day, Candidate, Stop, Trip } from '../types';

/** 휴대폰 바텀시트에서 카드로 스크롤할 때, 위에 고정된 ‘일정/후보’ 탭 줄에 가리지 않도록 띄울 높이(px) */
const SHEET_STICKY_OFFSET = 60;
/** 휴대폰 화면의 동그란 아이콘 버튼 공통 스타일 (상단바·시트 머리) */
const PHONE_ICON_BUTTON = 'grid size-11 shrink-0 place-items-center rounded-full p-0 text-sm leading-none';

interface TripPageProps {
    initialTrip: Trip;
    onOpenSettings: () => void;
}

export function TripPage({ initialTrip, onOpenSettings }: TripPageProps) {
    const toast = useToast();
    const confirm = useConfirm(); // 앱 자체 확인창 (브라우저 confirm() 대신)
    const { trip, saveStatus, syncState, syncMessage, commit, update, replace, getTrip } = useTrip(initialTrip);
    const permission = useTripPermission(trip.id);
    const editable = permission !== 'viewer';
    const owner = permission === 'owner';
    // 좌표 없는 후보가 있으면 지도 스크립트가 준비된 뒤 자동으로 위치를 찾아 채웁니다.
    const mapsReady = useMapsReady();
    useAutoLocateCandidates(trip, update, editable && mapsReady, toast);

    // ── 화면 상태 ──
    const [selectedDayId, setSelectedDayId] = useState(() => readItem(lastDayKey(trip.id)) ?? '');
    /** 선택된 일정 또는 후보 ID (지도와 목록이 공유) */
    const [selectedId, setSelectedId] = useState('');
    const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
    /** 순서 편집 모드 (드래그로 장소 순서 변경) */
    const [reorder, setReorder] = useState(false);
    const reordered = useRef(false); // 순서 편집 중 실제로 바뀐 적이 있는지 (완료 시 안내용)
    // ── 휴대폰 화면(폭 480px 이하) 상태 ──
    const isPhone = useMediaQuery(PHONE_QUERY);
    const isDesktop = useMediaQuery('(min-width: 851px)');
    const desktopScrollerRef = useRef<HTMLDivElement>(null);
    /** 바텀시트 높이 단계. 처음에는 절반 높이로 목록 일부를 보여줍니다. */
    const [sheetSnap, updateSheetSnap] = useState<SheetSnap>('half');
    const [routePanelOpen, setRoutePanelOpen] = useState(false);
    const phoneMenuRef = useRef<HTMLDetailsElement>(null);
    const setSheetSnap = (snap: SheetSnap) => {
        updateSheetSnap(snap);
        if (snap !== 'peek') setRoutePanelOpen(false);
    };
    /** 바텀시트 단계별 높이(px). BottomSheet 가 화면 크기를 재서 알려 줍니다. */
    const [sheetHeights, setSheetHeights] = useState<SheetHeights>({ peek: 0, half: 0, full: 0 });
    /** 바텀시트 목록 스크롤 영역 */
    const sheetScrollerRef = useRef<HTMLDivElement>(null);
    /** 휴대폰 날짜 칩 중 선택된 칩 (날짜가 바뀌면 가로 스크롤해서 보이게 하기 위해) */
    const activeChipRef = useRef<HTMLButtonElement>(null);

    // ── 모달 상태 ──
    const [dialog, setDialog] = useState<TripDialog | null>(null);
    const closeDialog = (type: TripDialog['type']) => setDialog(current => current?.type === type ? null : current);
    const editDayId = dialog?.type === 'editDay' ? dialog.id : undefined;

    // 브라우저 탭 제목을 여행 제목과 맞춥니다.
    useEffect(() => {
        document.title = `${trip.title} · TRIP TRACKER`;
    }, [trip.title]);

    // 저장된 날짜가 삭제됐거나 없으면 첫째 날을 보여줍니다. 새 여행처럼 날짜가 하나도 없으면 null.
    const day: Day | null = trip.days.find(item => item.id === selectedDayId) ?? trip.days[0] ?? null;

    // ── 파생 값 ──
    const { places: catalog, loading: catalogLoading } = useTripCatalog(trip);
    const candidates = useMemo(() => (trip.candidates ?? []).map(candidate => {
        const place = catalog.get(candidate.id);
        return place ? catalogCandidateView(candidate, place) : candidate;
    }), [trip.candidates, catalog]);
    const candidateMap = useMemo(() => new Map(candidates.map(place => [place.id, place])), [candidates]);
    const visibleStops = useMemo(() => day?.stops.map(stop => {
        const effective = effectiveStop(stop, candidateMap);
        const place = catalog.get(stop.id);
        return place ? catalogStopView({ ...effective, note: tripStopNote(stop, trip.candidates) }, place) : effective;
    }), [day, candidateMap, catalog, trip.candidates]);
    const route = useRouteCalculation(visibleStops ?? []);
    const { view, setView, search, setSearch, categories, setCategories, category, searchPins }
        = useTripListFilter(day, visibleStops, trip.candidates, editable && reorder);
    const editDay = editDayId ? trip.days.find(item => item.id === editDayId) ?? null : null;
    const dateRange = formatDateRange(trip);
    // 휴대폰 + 날짜가 있을 때만 ‘전체화면 지도 + 바텀시트’ 구성 (날짜가 없으면 안내 화면이라 일반 구성)
    const phoneLayout = isPhone && !!day;
    const desktopLayout = isDesktop && !!day;
    // 지도 아래쪽이 바텀시트에 가려지는 높이. 지도에서 위치를 옮길 때 이만큼을 피해 보이는 영역 가운데에 맞춥니다.
    // (시트 단계를 바꾸는 것과 같은 렌더링에서 새 높이가 지도에 전달되도록 여기서 계산)
    const bottomInset = phoneLayout ? sheetHeights[sheetSnap] : 0;

    // 휴대폰: 선택한 날짜 칩이 가로 스크롤 밖에 있으면 보이는 곳으로 옮깁니다. (날짜가 많을 때)
    // inline 'nearest': 이미 보이면 움직이지 않고, 가려졌을 때만 가까운 쪽 끝에 맞춥니다.
    useEffect(() => {
        activeChipRef.current?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
    }, [phoneLayout, day?.id]);

    // ── 데이터 변경 도우미 ──

    const actions = createTripActions({ getTrip, commit, update });
    const commitValidated = (next: Trip) => report(actions.save(next)) !== undefined;
    function report<T>(result: TripActionResult<T>): T | undefined {
        if (result.ok) return result.value;
        toast(result.error);
    }

    // ── 날짜 선택 ──
    const selectDay = (id: string) => {
        setSelectedDayId(id);
        setFocusRequest(null);
        writeItem(lastDayKey(trip.id), id); // 새로고침해도 같은 날짜를 보여주기 위해 기억
        setSelectedId('');
        setSearch('');
        setReorder(false);
    };

    // ── 지도·목록 선택 ──

    /**
     * 목록에서 해당 카드가 보이도록 스크롤합니다. 탭 전환 등으로 카드가 그려진 다음에 하도록 한 프레임 미룹니다.
     * 휴대폰: 바텀시트 목록 안에서만 스크롤해 카드를 시트 위쪽(고정 탭 줄 바로 아래)에 둡니다.
     *        (scrollIntoView 는 바깥 영역까지 움직일 수 있어 직접 위치를 계산)
     */
    const revealCard = (id: string) => {
        requestAnimationFrame(() => {
            const card = document.getElementById(`item-${id}`);
            if (!card) return;
            const scroller = phoneLayout ? sheetScrollerRef.current : desktopLayout ? desktopScrollerRef.current : null;
            if (scroller) {
                // 카드의 ‘목록 내용 기준’ 위치 = 화면상 위치 차이 + 현재 스크롤 양
                const top = card.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
                scroller.scrollTo({ top: Math.max(0, top - SHEET_STICKY_OFFSET), behavior: 'smooth' });
            } else {
                card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
        });
    };

    /** 목록 카드(또는 번호·배지 버튼) 클릭: 지도에서 해당 위치로 이동하고 정보창 열기 */
    const focusItem = (id: string) => {
        setSelectedId(id);
        if (phoneLayout) {
            // 휴대폰: 시트를 절반으로 내려 지도의 해당 위치가 보이게 하고, 누른 카드는 시트 위쪽에 남깁니다.
            setSheetSnap('half');
            revealCard(id);
        }
        setFocusRequest({ id, nonce: Date.now() });
    };

    /** 지도 핀·배지 클릭: 해당 종류의 탭으로 바꾸고 목록에서 카드가 보이도록 스크롤 */
    const onMapSelect = (id: string) => {
        setSelectedId(id);
        const isCandidate = !!trip.candidates?.some(candidate => candidate.id === id);
        if (!searchPins) setView(isCandidate ? 'candidates' : 'route');
        setReorder(false);
        if (phoneLayout && sheetSnap === 'peek') {
            // 휴대폰에서 시트가 손잡이만 보이면 절반까지 올려 카드를 보여줍니다.
            // 올라온 시트에 핀이 가려질 수 있으므로 핀도 보이는 영역 가운데로 옮깁니다.
            setSheetSnap('half');
            setFocusRequest({ id, nonce: Date.now() });
        }
        const listId = searchPins && view === 'candidates' && !isCandidate
            ? currentCandidateId((visibleStops ?? []).find(stop => stop.id === id) ?? {}) ?? id
            : id;
        revealCard(listId);
    };

    // ── 장소 동작 ──
    const toggleDone = (id: string, done: boolean) =>
        day && actions.toggleDone(day.id, id, done);

    const openDetail = (id: string) => {
        setSelectedId(id);
        setDialog({ type: 'detail', id: id });
    };

    const openCandidateDetail = (id: string) => {
        setSelectedId(id);
        setDialog({ type: 'candidateDetail', id });
    };

    const openStopEdit = (id: string | null) => {
        setDialog({ type: 'editStop', id: id });
    };

    /** 순서 편집 모드에서 드래그로 바뀐 순서 저장 */
    const reorderStops = (stops: Stop[]) => {
        reordered.current = true;
        if (day) actions.reorderStops(day.id, stops);
    };

    const toggleReorder = () => {
        if (reorder && reordered.current) toast('순서를 저장했습니다.');
        reordered.current = false;
        setSearch('');
        setReorder(!reorder);
    };

    const deleteStop = async (id: string) => {
        const title = day?.stops.find(stop => stop.id === id)?.title ?? '이 장소';
        // await: 사용자가 확인창에서 고를 때까지 기다립니다. 취소하면 아무것도 하지 않음
        if (!(await confirm({ title: `'${title}'을(를) 일정에서 삭제할까요?`, message: '삭제한 장소는 되돌릴 수 없습니다.', confirmLabel: '삭제', danger: true }))) return;
        if (!day) return;
        actions.deleteStop(day.id, id);
        setSelectedId(current => current === id ? '' : current);
        toast('일정에서 장소를 삭제했습니다.');
    };

    /** 장소 편집 저장. id 가 없으면 새 장소로 오늘 일정 끝에 추가합니다. */
    const saveStop = (input: Omit<Stop, 'id'> & { id?: string }) => {
        if (!day) return;
        const stop = report(actions.saveStop(day.id, input));
        if (!stop) return;
        setSelectedId(stop.id);
        closeDialog('editStop');
        toast(input.id ? '일정 변경 내용을 저장했습니다.' : '일정을 추가했습니다.');
    };

    // ── 장소 후보 동작 ──

    /** 새 장소 후보는 여행 공통 목록에 추가합니다. */
    const saveCandidate = (input: Omit<Candidate, 'id'> & { id?: string }) => {
        const candidate = report(actions.saveCandidate(input));
        if (!candidate) return;
        setSelectedId(candidate.id);
        closeDialog('editCandidate');
        toast((input.id ? '후보 변경 내용을 저장했습니다.' : '후보를 추가했습니다.') + (candidate.lat === null ? ' 위치를 지정하면 지도에서도 볼 수 있습니다.' : ''));
    };

    const deleteCandidate = async (id: string) => {
        const name = trip.candidates?.find(candidate => candidate.id === id)?.name ?? '이 후보';
        if (!(await confirm({ title: `'${name}' 후보를 삭제할까요?`, message: '후보함에서 삭제됩니다. 이미 추가한 일정은 유지됩니다.', confirmLabel: '삭제', danger: true }))) return;
        actions.deleteCandidate(id);
        closeDialog('editCandidate');
        if (selectedId === id) setSelectedId('');
    };

    const addRegisteredStop = (place: CatalogPlace) => {
        if (!day) return;
        try {
            const result = scheduleCatalogPlace(getTrip(), place, day.id);
            if (!commitValidated(result.trip)) return;
            closeDialog('addStop');
            closeDialog('pickStop');
            setSelectedId(result.stop.id);
            setSearch('');
            setReorder(false);
            toast('일정에 장소를 추가했습니다.');
        } catch (error) {
            toast(error instanceof Error ? error.message : '장소를 추가하지 못했습니다.');
        }
    };

    const addRegisteredCandidate = (place: CatalogPlace) => {
        const candidate = report(actions.saveCandidate(createCatalogCandidate(getTrip(), place)));
        if (!candidate) return;
        closeDialog('pickCandidate');
        setSelectedId(candidate.id);
        toast('등록된 장소를 후보에 담았습니다.');
    };

    const addCandidateToSchedule = (input: ScheduleCandidateInput) => {
        const result = report(actions.addCandidate(input));
        if (!result) return;
        closeDialog('scheduleCandidate');
        setSelectedDayId(result.dayId);
        setSelectedId(result.stopId);
        setView('route');
        setSearch('');
        setReorder(false);
        toast('선택한 위치에 일정을 추가했습니다.');
    };

    // ── 날짜 동작 ──

    /** 날짜 저장. 편집 중인 날짜가 없으면 새 날짜를 맨 뒤에 추가하고 그 날짜로 이동합니다. */
    const saveDay = (fields: DayFields) => {
        const targetId = report(actions.saveDay(editDayId, fields));
        if (!targetId) return;
        closeDialog('editDay');
        selectDay(targetId);
        toast(editDayId ? '날짜 정보를 저장했습니다.' : '새 날짜를 추가했습니다. ‘장소 추가’로 일정을 채우세요.');
    };

    const deleteDay = async () => {
        if (!editDay) return;
        const ok = await confirm({
            title: `'${editDay.title || shortDate(editDay.date) || '이 날짜'}'을(를) 삭제할까요?`,
            message: `이 날짜의 일정 ${editDay.stops.length}곳도 함께 삭제됩니다. 여행 공통 후보함은 유지됩니다.`,
            confirmLabel: '날짜 삭제',
            danger: true,
        });
        if (!ok) return;
        const nextDayId = actions.deleteDay(editDay.id);
        closeDialog('editDay');
        selectDay(nextDayId);
        toast('날짜를 삭제했습니다.');
    };

    // ── 기타 ──

    const saveInfo = (info: TripInfo) => {
        if (commitValidated({ ...getTrip(), ...info })) closeDialog('info');
    };

    // ── 화면 조각 ──
    // 넓은 화면(일반 구성)과 휴대폰(지도 + 바텀시트 구성)이 같은 조각을 배치만 다르게 해서 씁니다.

    /** 상단 바: 저장 상태 + 저장·백업 + 설정 */
    const [sharingOpen, setSharingOpen] = useState(false);
    const openSharing = () => setSharingOpen(true);
    const header = (
        <AppHeader>
            {!editable ? <span className="rounded-full bg-light px-2 py-1 text-xs text-accent-ink">보기 전용</span> : syncState === 'conflict' ? (
                // 충돌을 '나중에'로 미뤘다면 여기를 눌러 선택창을 다시 엽니다.
                <button type="button" role="status" className="text-[11px] font-semibold text-danger underline max-tab:text-[10px]" onClick={() => requestConflictPrompt(trip.id)}>
                    {saveStatus}
                </button>
            ) : (
                // 실패 사유는 마우스를 올리면 보이게 합니다. (휴대폰에서는 공간이 좁아 숨김)
                <span role="status" title={syncMessage || undefined} className={`text-[11px] max-tab:text-[10px] max-phone:hidden ${syncState === 'error' ? 'text-danger' : 'text-muted'}`}>
                    {saveStatus}
                    {/* 클라우드 저장 완료면 초록 체크 SVG 아이콘 */}
                    {syncState === 'saved' && <Check className="icon ml-0.5 text-green" />}
                </span>
            )}
            {owner && <button type="button" className={headerButton} onClick={openSharing}><Users className="size-5 shrink-0" />여행 공유</button>}
            {editable && <button type="button" className={headerButton} onClick={() => setDialog({ type: 'correction' })}><MapPin className="size-5 shrink-0" />좌표 보정</button>}
            <button type="button" className={headerButton} onClick={() => editable ? setDialog({ type: 'storage' }) : exportTrip(getTrip())}><Cloud className="size-5 shrink-0" />{editable ? '저장·백업' : '백업'}</button>
            <button type="button" className={headerIconButton} onClick={onOpenSettings} aria-label="설정" title="설정"><Settings className="size-5 shrink-0" /></button>
        </AppHeader>
    );

    /** 여행 소개: 여행 목록 링크, 제목, 여행 정보 편집 (휴대폰에서는 바텀시트 맨 아래) */
    const introSection = (
        <section className="flex items-center justify-between gap-5 pt-10 pb-9 max-tab:py-[26px] print:py-[15px]">
            <div className="min-w-0">
                <a href="#/" className="mb-3 inline-block text-[11px] text-muted no-underline print:hidden"><ArrowLeft className="icon mr-0.5" />여행 목록</a>

                <p className="eyebrow max-phone:text-[9px]">{[dateRange || '날짜 미정', trip.companion].filter(Boolean).join(' · ')}</p>
                <h1 className="m-0 text-[clamp(25px,3vw,38px)] leading-[1.3] font-[550] tracking-[-1.8px] max-phone:text-[27px]">
                    {trip.title}
                    {editable && <button type="button" className="btn btn-text ml-3 align-middle text-[11px] font-semibold print:hidden" onClick={() => setDialog({ type: 'info' })}>
                        여행 정보 편집
                    </button>}
                </h1>
                {trip.tagline && <p className="mt-[13px] text-[13px] text-muted max-tab:text-[12px]">{trip.tagline}</p>}
            </div>
            <div className="flex shrink-0 flex-col gap-[3px] border-l border-line pl-7 max-tab:hidden">
                <span className="text-[12px] text-muted">{trip.days.length}일 여행</span>
                {trip.highlight && <strong className="text-[15px]">{trip.highlight}</strong>}
                {trip.highlightSub && <small className="text-[11px] text-muted">{trip.highlightSub}</small>}
            </div>
        </section>
    );

    /** 날짜 탭 (날짜가 많으면 가로 스크롤). [scrollbar-width:none]: 가로 스크롤은 유지하되 스크롤 막대는 숨깁니다. */
    const dayTabs = <DayTabs days={trip.days} selectedId={day?.id} activeRef={activeChipRef} onSelect={selectDay} onAdd={editable ? () => setDialog({ type: 'editDay', id: null }) : undefined} />;

    const candidateList = <CandidateList trip={{ ...trip, candidates }} stops={visibleStops} search={search} category={categories.candidates} selectedId={selectedId}
        onFocus={focusItem} onDetail={openCandidateDetail}
        onSchedule={editable ? id => setDialog({ type: 'scheduleCandidate', id }) : undefined} />;

    /** 날짜가 하나도 없을 때도 여행 공통 후보는 관리할 수 있습니다. */
    const noDays = (
        <div className="my-10 rounded-xl border border-dashed border-line p-10 text-center">
            <p className="mb-4 text-muted">날짜를 정하기 전에도 장소 후보를 모아둘 수 있습니다.</p>
            {editable && <><button type="button" className="btn btn-primary" onClick={() => setDialog({ type: 'editDay', id: null })}><Plus className="icon" />첫 날짜 추가</button>
            <button type="button" className="btn btn-outline ml-2" onClick={() => setDialog({ type: 'addCandidate' })}><Plus className="icon" />후보 추가</button></>}
            <div className="mt-5 text-left">
                <PlaceCategoryChips ariaLabel="후보 카테고리" value={categories.candidates}
                    onChange={value => setCategories(current => ({ ...current, candidates: value }))} />
                {candidateList}
            </div>
        </div>
    );

    // 아래 조각들은 날짜가 있을 때만 씁니다. (day 가 null 이면 null)
    const changeCategory = (value: string) => {
        setCategories(current => ({ ...current, [view]: value }));
        setFocusRequest(null);
    };
    const heading = (layout: 'desktop' | 'phone' | 'regular') => day && <PlannerHeading day={day} candidates={view === 'candidates'} tripTitle={trip.title} layout={layout}
        onEditDay={editable ? () => setDialog({ type: 'editDay', id: day.id }) : undefined}
        onAdd={editable ? () => view === 'candidates' ? setDialog({ type: 'addCandidate' }) : setDialog({ type: 'addStop' }) : undefined} />;

    /** 지도 (휴대폰: 영역을 꽉 채우는 fill 모드 + 바텀시트 높이만큼 아래 여백) */
    const tripMap = day && (
        <TripMap
            stops={visibleStops ?? day.stops}
            candidates={candidates}
            selectedId={selectedId}
            focusRequest={focusRequest}
            onSelect={onMapSelect}
            onStopDetail={openDetail}
            onCandidateDetail={openCandidateDetail}
            onOpenSettings={onOpenSettings}
            variant={phoneLayout ? 'fill' : desktopLayout ? 'panel' : 'card'}
            bottomInset={bottomInset}
            routePanelOpen={routePanelOpen}
            onRoutePanelChange={open => {
                if (open && phoneLayout) setSheetSnap('peek');
                setRoutePanelOpen(open);
            }}
            mapControlsHidden={phoneLayout && sheetSnap === 'full'}
            route={route}
            searchPins={searchPins}
        />
    );

    /** 비용 합계·주의 문구·여행 인원·안내 (넓은 화면은 지도 아래, 휴대폰은 바텀시트 목록 아래) */
    const dayInfo = day && !searchPins && (!editable || !reorder) && <DayInfoPanel day={day} trip={trip}
        onTravelersChange={editable ? actions.setTravelers : undefined} onEditInfo={editable ? () => setDialog({ type: 'info' }) : undefined} />;

    const schedule = day && <ScheduleList day={day} stops={visibleStops ?? day.stops} candidateMap={candidateMap}
        matchingIds={searchPins} routeResults={route.currentRoute?.results} selectedId={selectedId} timeZone={trip.timeZone} onFocus={focusItem} onToggleDone={editable ? toggleDone : undefined}
        onDetail={openDetail} />;

    const listSection = day && <TripListSection stops={day.stops} candidateCount={trip.candidates?.length ?? 0}
        layout={phoneLayout ? 'phone' : desktopLayout ? 'desktop' : 'regular'} view={view} onViewChange={next => { if (next !== view) { setView(next); setReorder(false); setSearch(''); setFocusRequest(null); } }}
        search={search} onSearchChange={value => {
            setSearch(value);
            setFocusRequest(null);
            if (value.trim() && phoneLayout && sheetSnap === 'full') setSheetSnap('half');
        }} reorder={editable && reorder} toggleReorder={editable ? toggleReorder : undefined} reorderStops={reorderStops}
        category={category} onCategoryChange={changeCategory} onEditStop={openStopEdit} onDeleteStop={deleteStop} candidates={candidateList} schedule={schedule} />;

    /** 모달 모음 (두 구성 공통) */

    const onApplyCoordinates = (changes: Parameters<typeof applyCoordinateChanges>[1]) => {
        const result = applyCoordinateChanges(getTrip(), changes);
        if (result.applied && !commitValidated(result.trip)) return;
        closeDialog('correction');
        toast(`${result.applied}개 좌표를 저장했습니다.${result.applied < changes.length ? ' 조회 후 수정된 위치는 다시 조회해 주세요.' : ''}`);
    };
    const dialogs = <>{sharingOpen && owner && <TripCollaboratorsDialog id={trip.id} onClose={() => setSharingOpen(false)} />}<TripDialogs onPickRegistered={() => setDialog({ type: 'pickStop' })} onBackToAddMode={() => setDialog({ type: 'addStop' })} onPickCandidate={id => setDialog({ type: 'scheduleCandidate', id })} onAddRegistered={addRegisteredStop} onAddRegisteredCandidate={addRegisteredCandidate}
        openCandidatePicker={() => setDialog({ type: 'pickCandidate' })} openCandidateMode={() => setDialog({ type: 'addCandidate' })} openNewCandidate={() => setDialog({ type: 'editCandidate', id: null })} dialog={editable || dialog?.type === 'detail' || dialog?.type === 'candidateDetail' ? dialog : null} closeDialog={closeDialog} trip={trip} day={day}
        visibleStops={visibleStops} catalog={catalog} catalogLoading={catalogLoading} editable={editable}
        openCandidateEdit={id => setDialog({ type: 'editCandidate', id })}
        onApplyCoordinates={onApplyCoordinates} addCandidateToSchedule={addCandidateToSchedule}
        openStopEdit={openStopEdit} saveStop={saveStop} saveDay={saveDay} deleteDay={deleteDay}
        saveCandidate={saveCandidate} deleteCandidate={deleteCandidate} saveInfo={saveInfo}
        getTrip={getTrip} replace={replace} saveStatus={saveStatus} /></>;

    // ── PC: 왼쪽 일정 목록 / 오른쪽 지도. 전체 탭 없이 날짜별로 선택합니다. ──
    if (desktopLayout && day) {
        return <DesktopPlannerLayout header={header} dayTabs={dayTabs} scrollerRef={desktopScrollerRef}
            heading={heading('desktop')} list={listSection} dayInfo={dayInfo} tagline={trip.tagline} map={tripMap} dialogs={dialogs} />;
    }

    // ── 휴대폰 구성: 낮은 상단 바 + 날짜 칩 고정, 남은 화면 전체가 지도, 목록은 지도 위 바텀시트 ──
    if (phoneLayout && day) {
        /** 휴대폰 상단 바: 뒤로(여행 목록) / 여행 제목(길면 …) / 충돌 알림 / 저장·백업 / 설정. 아이콘은 모두 lucide SVG */
        const phoneHeader = (
            <header className="flex h-[52px] shrink-0 items-center gap-1 border-b border-line bg-paper px-1.5">
                <a href="#/" aria-label="여행 목록으로" className={`${PHONE_ICON_BUTTON} text-ink no-underline`}><ArrowLeft className="size-5" /></a>
                {/* min-w-0 + truncate: 남는 폭만큼만 차지하고 넘치면 … 으로 줄입니다. */}
                <strong title={trip.title} className="line-clamp-2 min-w-0 flex-1 wrap-anywhere text-sm leading-tight font-semibold tracking-tight">{trip.title}</strong>
                {!editable && <span className="shrink-0 rounded-full bg-light px-2 py-1 text-xs text-accent-ink">보기 전용</span>}
                {editable && syncState === 'conflict' && (
                    // 충돌을 '나중에'로 미뤘을 때만 보이는 알림 (눌러서 선택창 다시 열기)
                    <button type="button" className="shrink-0 rounded-full px-2.5 py-1.5 text-[11px] font-semibold text-danger underline" onClick={() => requestConflictPrompt(trip.id)}>
                        <TriangleAlert className="icon mr-0.5" />충돌
                    </button>
                )}
                <details ref={phoneMenuRef} className="relative z-20 shrink-0">
                    <summary aria-label="여행 도구 및 회원 메뉴" className={PHONE_ICON_BUTTON + ' cursor-pointer list-none [&::-webkit-details-marker]:hidden'}><Ellipsis className="size-5" /></summary>
                    <div className="absolute right-0 top-full grid min-w-44 rounded-lg border border-line bg-paper p-1 shadow-card">
                        {owner && <button type="button" className="flex min-h-11 items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-bg"
                            onClick={() => { if (phoneMenuRef.current) phoneMenuRef.current.open = false; openSharing(); }}><Users className="size-4" />여행 공유</button>}
                        {([
                            ...(editable ? [['전체 동선 좌표 보정', MapPin, () => setDialog({ type: 'correction' })] as const] : []),
                            [editable ? '저장·백업' : '백업', Cloud, () => editable ? setDialog({ type: 'storage' }) : exportTrip(getTrip())],
                            ['설정', Settings, onOpenSettings],
                        ] as const).map(([label, Icon, action]) => <button key={label} type="button"
                            className="flex min-h-11 items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-bg"
                            onClick={() => { if (phoneMenuRef.current) phoneMenuRef.current.open = false; action(); }}><Icon className="size-4" />{label}</button>)}
                        <div className="mt-1 border-t border-line pt-1"><MemberNavigationLinks onNavigate={() => { if (phoneMenuRef.current) phoneMenuRef.current.open = false; }} /></div>
                    </div>
                </details>
            </header>
        );

        return <PhonePlannerLayout header={phoneHeader} dayTabs={dayTabs} heading={heading('phone')}
            map={tripMap} list={listSection} dayInfo={dayInfo} intro={introSection} dialogs={dialogs}
            snap={sheetSnap} onSnapChange={setSheetSnap} onHeightsChange={setSheetHeights} scrollerRef={sheetScrollerRef} />;
    }

    // ── 일반 구성 (태블릿·PC, 또는 날짜가 없는 휴대폰) ──
    return <RegularPlannerLayout header={header} intro={introSection} dayTabs={dayTabs} empty={day ? undefined : noDays}
        heading={heading('regular')} map={tripMap} dayInfo={dayInfo} list={listSection} dialogs={dialogs} />;
}


