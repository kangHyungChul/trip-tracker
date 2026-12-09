import { useCatalogCategories } from '../hooks/useCatalogCategories';
// 여행 화면에서 날짜, 지도 선택과 편집 흐름을 조정합니다.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { closeUrlPanel, useUrlJson, useUrlText } from '../hooks/useHashRoute';

import { ArrowLeft, Check, Plus, TriangleAlert, Users } from 'lucide-react';
import { AppHeader, headerButton, headerIconButton } from '../components/AppHeader';
import { TripToolsMenu } from '../components/TripToolsMenu';
import { NewPlaceReportDialog } from '../components/PlaceReportForm';
import { useMemberAccount } from '../hooks/useMemberAccount';
import { DesktopPlannerLayout, PhonePlannerLayout, RegularPlannerLayout } from '../components/PlannerLayouts';
import { DayTabs } from '../components/DayTabs';
import { PlannerHeading } from '../components/PlannerHeading';
import { currentCandidateId, isScheduledFrom } from '../lib/itinerary';
import { candidateMatches } from '../lib/tripSearch';
import { categoryMatches } from '../lib/placeCategories';
import { CandidateList } from '../components/CandidateList';
import { ScheduleList } from '../components/ScheduleList';
import { CandidateDetailHeading, CandidateDetailPanel, StopDetailHeading, StopDetailPanel } from '../components/StopDetailPanel';
import { DayInfoPanel } from '../components/DayInfoPanel';
import { TripListSection } from '../components/TripListSection';
import { PlaceCategoryChips } from '../components/PlaceCategoryChips';
import { useTripCatalog } from '../hooks/useTripCatalog';
import { catalogCandidateView, catalogStopView, hasCatalogLink, tripStopNote } from '../lib/tripCatalog';
import { TripMap, type FocusRequest } from '../components/TripMap';
import { useTripPermission } from '../hooks/useTripPermission';
import { exportTrip } from '../lib/backup';
import { TripDialogs, type TripDialog } from '../components/TripDialogs';
import { useTripListFilter } from '../hooks/useTripListFilter';
import { useRouteCalculation } from '../hooks/useRouteCalculation';
import { lastDayKey, readItem, writeItem } from '../lib/storage';
import { formatDateRange } from '../lib/tripSummary';
import { requestConflictPrompt } from '../lib/sync';
import { DESKTOP_QUERY, SHEET_QUERY, useMediaQuery } from '../hooks/useMediaQuery';
import { useToast } from '../hooks/useToast';
import { useTrip } from '../hooks/useTrip';
import { useTripEditor } from '../hooks/useTripEditor';
import { usePlannerSheet } from '../hooks/usePlannerSheet';
import type { Day, Stop, Trip } from '../types';

function isTripDetail(value: unknown) {
    return !!value && typeof value === 'object' && 'kind' in value && 'id' in value
        && (value.kind === 'stop' || value.kind === 'candidate') && typeof value.id === 'string';
}

function isTripDialog(value: unknown) {
    if (!value || typeof value !== 'object' || !('type' in value) || typeof value.type !== 'string') return false;
    if (['info', 'storage', 'sharing', 'pickStop', 'pickCandidate', 'overview'].includes(value.type)) return true;
    if (!('id' in value)) return false;
    if (value.type === 'scheduleCandidate') return typeof value.id === 'string';
    return ['editStop', 'editDay', 'editCandidate'].includes(value.type) && (value.id === null || typeof value.id === 'string');
}

function keepTripPanel(panel: TripDialog) {
    return panel.type === 'pickStop' || panel.type === 'pickCandidate' || panel.type === 'info'
        || ((panel.type === 'editStop' || panel.type === 'editDay' || panel.type === 'editCandidate') && panel.id !== null);
}
/** 휴대폰 바텀시트에서 카드로 스크롤할 때, 위에 고정된 ‘일정/후보’ 탭 줄에 가리지 않도록 띄울 높이(px) */
const SHEET_STICKY_OFFSET = 60;
/** 휴대폰 화면의 동그란 아이콘 버튼 공통 스타일 (상단바·시트 머리) */
const PHONE_ICON_BUTTON = 'icon-btn text-ink';

interface TripPageProps {
    initialTrip: Trip;
}

export function TripPage({ initialTrip }: TripPageProps) {
    const toast = useToast();
    const { user } = useMemberAccount();
    const [reportOpen, setReportOpen] = useState(false);
    const { trip, saveStatus, syncState, syncMessage, commit, update, replace, getTrip } = useTrip(initialTrip);
    const permission = useTripPermission(trip.id);
    const editable = permission !== 'viewer';
    const owner = permission === 'owner';
    // 좌표 없는 후보가 있으면 지도 스크립트가 준비된 뒤 자동으로 위치를 찾아 채웁니다.

    // ── 화면 상태 ──
    const [initialDayId] = useState(() => readItem(lastDayKey(trip.id)) ?? '');
    const [selectedDayId, setSelectedDayId] = useUrlText('day', initialDayId);
    /** 선택된 일정 또는 후보 ID (지도와 목록이 공유) */
    const [selectedId, setSelectedId] = useState('');
    const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
    /** 순서 편집 모드 (드래그로 장소 순서 변경) */
    const [reorder, setReorder] = useState(false);
    const reordered = useRef(false); // 순서 편집 중 실제로 바뀐 적이 있는지 (완료 시 안내용)
    // ── 화면 구성: 바텀시트(768px 미만, 장소 탐색·관리자와 같은 기준) / PC(851px 이상) ──
    const isPhone = useMediaQuery(SHEET_QUERY);
    const isDesktop = useMediaQuery(DESKTOP_QUERY);
    const desktopScrollerRef = useRef<HTMLDivElement>(null);
    const sheet = usePlannerSheet();
    /** 휴대폰 날짜 칩 중 선택된 칩 (날짜가 바뀌면 가로 스크롤해서 보이게 하기 위해) */
    const activeChipRef = useRef<HTMLButtonElement>(null);

    // ── 모달 상태 ──
    const [urlDialog, setUrlDialog] = useUrlJson<TripDialog | null>('panel', null, value =>
        isTripDialog(value) && keepTripPanel(value as TripDialog));
    const [temporaryDialog, setTemporaryDialog] = useState<TripDialog | null>(null);
    useEffect(() => {
        const clear = () => { setTemporaryDialog(null); setReportOpen(false); };
        window.addEventListener('trip-history-navigation', clear);
        return () => window.removeEventListener('trip-history-navigation', clear);
    }, []);
    const requestedDialog = temporaryDialog ?? urlDialog;
    function setDialog(next: TripDialog) {
        if (keepTripPanel(next)) {
            setTemporaryDialog(null);
            setUrlDialog(next);
        } else {
            setTemporaryDialog(next);
        }
    }
    /** 상세를 연 장소 (일정 또는 후보). 일정·후보 모두 같은 자리(PC 패널·휴대폰 시트)에 엽니다. */
    const [detailRef, setDetailRef] = useUrlJson<{ kind: 'stop' | 'candidate'; id: string } | undefined>('detail', undefined, isTripDetail);
    const detailBackRef = useRef<HTMLButtonElement>(null);
    /** PC 장소 상세 패널 (지도 왼쪽). 지도가 이 너비만큼 피해서 위치를 보여 줍니다. */
    const detailDockRef = useRef<HTMLElement>(null);
    const listPosition = useRef<{ top: number; dayId: string; opener: HTMLElement | null }>(null);
    const closeDialog = (type: TripDialog['type']) => {
        if (temporaryDialog?.type === type) setTemporaryDialog(null);
        if (urlDialog && requestedDialog?.type === type) closeUrlPanel('panel');
    };

    // 브라우저 탭 제목을 여행 제목과 맞춥니다.
    useEffect(() => {
        document.title = `${trip.title} · TRIP TRACKER`;
    }, [trip.title]);

    // 저장된 날짜가 삭제됐거나 없으면 첫째 날을 보여줍니다. 새 여행처럼 날짜가 하나도 없으면 null.
    const day: Day | null = trip.days.find(item => item.id === selectedDayId) ?? trip.days[0] ?? null;
    const dialog = requestedDialog && (
        requestedDialog.type === 'editStop' && requestedDialog.id !== null && !day?.stops.some(stop => stop.id === requestedDialog.id)
        || requestedDialog.type === 'editDay' && requestedDialog.id !== null && !trip.days.some(item => item.id === requestedDialog.id)
        || (requestedDialog.type === 'editCandidate' || requestedDialog.type === 'scheduleCandidate') && requestedDialog.id !== null
            && !trip.candidates?.some(item => item.id === requestedDialog.id)
    ) ? null : requestedDialog;

    // ── 파생 값 ──
    const { places: catalog, loading: catalogLoading } = useTripCatalog(trip);
    const categoryGroups = useCatalogCategories();
    const candidates = useMemo(() => (trip.candidates ?? []).map(candidate => {
        const place = catalog.get(candidate.id);
        return place ? catalogCandidateView(candidate, place, categoryGroups) : candidate;
    }), [trip.candidates, catalog, categoryGroups]);
    const visibleStops = useMemo(() => day?.stops.map(stop => {
        const place = catalog.get(stop.id);
        return place ? catalogStopView({ ...stop, note: tripStopNote(stop, trip.candidates) }, place, categoryGroups) : stop;
    }), [day, catalog, trip.candidates, categoryGroups]);
    const route = useRouteCalculation(visibleStops ?? []);
    const { view, setView, search, setSearch, categories, setCategories, category, searchPins }
        = useTripListFilter(day, visibleStops, trip.candidates, editable && reorder);
    const dateRange = formatDateRange(trip);
    // 휴대폰 + 날짜가 있을 때만 ‘전체화면 지도 + 바텀시트’ 구성 (날짜가 없으면 안내 화면이라 일반 구성)
    const phoneLayout = isPhone && !!day;
    const desktopLayout = isDesktop && !!day;
    // 지도 아래쪽이 바텀시트에 가려지는 높이. 지도에서 위치를 옮길 때 이만큼을 피해 보이는 영역 가운데에 맞춥니다.
    // (시트 단계를 바꾸는 것과 같은 렌더링에서 새 높이가 지도에 전달되도록 여기서 계산)
    const bottomInset = phoneLayout ? sheet.heights[sheet.snap] : 0;
    const detailStop = detailRef?.kind === 'stop' ? visibleStops?.find(stop => stop.id === detailRef.id) : undefined;
    const detailCandidate = detailRef?.kind === 'candidate' ? candidates.find(candidate => candidate.id === detailRef.id) : undefined;
    /** 후보 목록에 보이는 순서 (이전·다음 이동용, 목록과 같은 검색·카테고리 조건) */
    const listedCandidates = candidates.filter(candidate => categoryMatches(candidate.category, categories.candidates) && candidateMatches(candidate, search));
    const activeDetailId = (detailStop ?? detailCandidate)?.id;
    const detailIndex = detailStop && visibleStops ? visibleStops.indexOf(detailStop) : -1;
    const listScroller = phoneLayout ? sheet.scrollerRef : desktopLayout ? desktopScrollerRef : null;

    useLayoutEffect(() => {
        if (activeDetailId) {
            if (phoneLayout && listScroller?.current) listScroller.current.scrollTop = 0;
            if (!document.activeElement?.matches('[data-detail-navigation]:enabled')) {
                detailBackRef.current?.focus({ preventScroll: true });
            }
            if (!phoneLayout && !desktopLayout) detailBackRef.current?.scrollIntoView({ block: 'nearest' });
            return;
        }
        const savedPosition = listPosition.current;
        if (!savedPosition) return;
        listPosition.current = null;
        if (savedPosition.dayId !== day?.id) return;
        // 상세를 보는 동안 목록이 가려지는 화면(휴대폰 시트·중간 폭)은 돌아오면 보던 위치로 되돌립니다. (PC는 목록이 계속 보임)
        if (!desktopLayout) {
            if (listScroller?.current) listScroller.current.scrollTop = savedPosition.top;
            else window.scrollTo({ top: savedPosition.top, behavior: 'instant' });
        }
        savedPosition.opener?.focus({ preventScroll: true });
    }, [activeDetailId, day?.id, desktopLayout, listScroller, phoneLayout]);

    const closeDetail = () => {
        setDetailRef(undefined);
    };

    // 휴대폰: 선택한 날짜 칩이 가로 스크롤 밖에 있으면 보이는 곳으로 옮깁니다. (날짜가 많을 때)
    // inline 'nearest': 이미 보이면 움직이지 않고, 가려졌을 때만 가까운 쪽 끝에 맞춥니다.
    useEffect(() => {
        activeChipRef.current?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
    }, [phoneLayout, day?.id]);

    // ── 날짜 선택 ──
    /** 목록 검색어와 순서 편집 모드를 풀어 기본 목록으로 */
    const resetList = () => {
        setSearch('');
        setReorder(false);
    };
    const selectDay = (id: string) => {
        closeDetail();
        setSelectedDayId(id);
        setFocusRequest(null);
        writeItem(lastDayKey(trip.id), id); // 새로고침해도 같은 날짜를 보여주기 위해 기억
        setSelectedId('');
        resetList();
    };

    const editor = useTripEditor({
        trip, day, getTrip, commit, update,
        ui: {
            select: setSelectedId,
            deselect: id => setSelectedId(current => current === id ? '' : current),
            close: closeDialog,
            selectDay,
            showStop: (dayId, stopId) => {
                closeDetail();
                setSelectedDayId(dayId);
                setSelectedId(stopId);
                setView('route');
                resetList();
            },
            resetList,
        },
    });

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
            const scroller = phoneLayout ? sheet.scrollerRef.current : desktopLayout ? desktopScrollerRef.current : null;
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
        closeDetail();
        setSelectedId(id);
        if (phoneLayout) {
            if (sheet.snap === 'peek') sheet.setSnap('half');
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
        if (!isCandidate && (!searchPins || view === 'route')) {
            openDetail(id, true);
            return;
        }
        if (isCandidate && (!searchPins || view === 'candidates')) {
            openCandidateDetail(id, true);
            return;
        }
        closeDetail();
        if (phoneLayout && sheet.snap === 'peek') {
            // 휴대폰에서 시트가 손잡이만 보이면 절반까지 올려 카드를 보여줍니다.
            // 올라온 시트에 핀이 가려질 수 있으므로 핀도 보이는 영역 가운데로 옮깁니다.
            sheet.setSnap('half');
            setFocusRequest({ id, nonce: Date.now() });
        }
        const listId = searchPins && view === 'candidates' && !isCandidate
            ? currentCandidateId((visibleStops ?? []).find(stop => stop.id === id) ?? {}) ?? id
            : id;
        revealCard(listId);
    };

    // ── 장소 동작 (데이터 변경은 editor, 여기서는 화면 상태만) ──
    /** 일정·후보 상세 열기 (같은 동작): 목록 위치 기억 → 선택 → 지도 이동 */
    const showDetail = (kind: 'stop' | 'candidate', id: string, fromMap: boolean) => {
        if (!activeDetailId && day) {
            listPosition.current = {
                dayId: day.id, top: listScroller?.current?.scrollTop ?? window.scrollY,
                opener: fromMap ? null : document.getElementById(`item-${id}`)?.querySelector('h3 button') ?? null,
            };
        }
        setSelectedId(id);
        setDetailRef({ kind, id });
        if (phoneLayout && sheet.snap === 'peek') sheet.setSnap('half');
        setFocusRequest({ id, nonce: Date.now(), showInfo: fromMap, scrollPage: false });
    };
    const openDetail = (id: string, fromMap = false) => showDetail('stop', id, fromMap);
    const openCandidateDetail = (id: string, fromMap = false) => showDetail('candidate', id, fromMap);
    const openStopEdit = (id: string | null) => setDialog({ type: 'editStop', id });

    /** 순서 편집 모드에서 드래그로 바뀐 순서 저장 */
    const reorderStops = (stops: Stop[]) => {
        reordered.current = true;
        editor.reorderStops(stops);
    };
    const toggleReorder = () => {
        if (reorder && reordered.current) toast('순서를 저장했습니다.');
        reordered.current = false;
        setSearch('');
        setReorder(!reorder);
    };

    // ── 화면 조각 ──
    // 넓은 화면(일반 구성)과 휴대폰(지도 + 바텀시트 구성)이 같은 조각을 배치만 다르게 해서 씁니다.

    /** 여행 도구 메뉴 (PC·휴대폰 공통 항목) */
    const toolsMenuProps = {
        editable, owner,
        onShare: () => setDialog({ type: 'sharing' }),
        onEditInfo: () => setDialog({ type: 'info' }),
        onOverview: () => setDialog({ type: 'overview' }),
        onStorage: () => setDialog({ type: 'storage' }),
        onExport: () => exportTrip(getTrip()),
        onReportPlace: user ? () => setReportOpen(true) : undefined,
    };

    /** 상단 바: 저장 상태 + 여행 공유 + 여행 도구 메뉴 */
    const header = (
        <AppHeader>
            {!editable ? <span className="rounded-md bg-sunken px-2 py-1 text-xs font-semibold text-muted">보기 전용</span> : syncState === 'conflict' ? (
                // 충돌을 '나중에'로 미뤘다면 여기를 눌러 선택창을 다시 엽니다.
                <button type="button" role="status" className="text-xs font-semibold text-danger underline" onClick={() => requestConflictPrompt(trip.id)}>
                    {saveStatus}
                </button>
            ) : (
                // 실패 사유는 마우스를 올리면 보이게 합니다. (휴대폰에서는 공간이 좁아 숨김)
                <span role="status" title={syncMessage || undefined} className={`text-xs max-phone:hidden ${syncState === 'error' ? 'text-danger' : 'text-muted'}`}>
                    {saveStatus}
                    {syncState === 'saved' && <Check className="icon ml-0.5 text-success" />}
                </span>
            )}
            {owner && <button type="button" className={headerButton} onClick={toolsMenuProps.onShare}><Users className="size-4 shrink-0" />여행 공유</button>}
            <TripToolsMenu variant="desktop" triggerClassName={headerIconButton} {...toolsMenuProps} />
        </AppHeader>
    );

    /** 여행 소개: 여행 목록 링크와 기본 정보 (휴대폰에서는 바텀시트 맨 아래) */
    const introSection = (
        <section className="flex items-end justify-between gap-6 pt-8 pb-6 max-tab:py-6 print:py-4">
            <div className="min-w-0">
                <a href="#/" className="btn btn-ghost btn-sm mb-2 -ml-3 text-muted print:hidden"><ArrowLeft className="size-4" />여행 목록</a>

                <p className="eyebrow flex flex-wrap gap-x-3"><span className="tabular-nums">{dateRange || '날짜 미정'}</span>{trip.companion && <span>{trip.companion}</span>}</p>
                <h1 className="m-0 text-3xl font-bold">
                    {trip.title}
                </h1>
                {trip.tagline && <p className="mt-2 text-sm text-muted">{trip.tagline}</p>}
            </div>
            <div className="flex shrink-0 flex-col gap-1 border-l border-line pl-6 max-tab:hidden">
                <span className="text-xs text-muted">{trip.days.length}일 여행</span>
                {trip.highlight && <strong className="text-base">{trip.highlight}</strong>}
                {trip.highlightSub && <small className="text-xs text-muted">{trip.highlightSub}</small>}
            </div>
        </section>
    );

    /** 날짜 탭 (날짜가 많으면 가로 스크롤). [scrollbar-width:none]: 가로 스크롤은 유지하되 스크롤 막대는 숨깁니다. */
    const dayTabs = <DayTabs days={trip.days} selectedId={day?.id} activeRef={activeChipRef} onSelect={selectDay} onAdd={editable ? () => setDialog({ type: 'editDay', id: null }) : undefined} />;

    const candidateList = <CandidateList trip={{ ...trip, candidates }} stops={visibleStops} search={search} category={categories.candidates} selectedId={selectedId}
        onFocus={focusItem} onDetail={id => openCandidateDetail(id)}
        canSchedule={id => !catalog.get(id)?.closed_at}
        onSchedule={editable ? id => setDialog({ type: 'scheduleCandidate', id }) : undefined} />;

    /** 날짜가 하나도 없을 때도 여행 공통 후보는 관리할 수 있습니다. */
    const noDays = (
        <div className="my-10 rounded-xl border border-dashed border-line p-10 text-center">
            <p className="mb-4 text-muted">날짜를 정하기 전에도 장소 후보를 모아둘 수 있습니다.</p>
            {editable && <><button type="button" className="btn btn-primary" onClick={() => setDialog({ type: 'editDay', id: null })}><Plus className="icon" />첫 날짜 추가</button>
            <button type="button" className="btn btn-outline ml-2" onClick={() => setDialog({ type: 'pickCandidate' })}><Plus className="icon" />후보 추가</button></>}
            <div className="mt-5 text-left">
                <PlaceCategoryChips scroll className="mb-3" ariaLabel="후보 카테고리" value={categories.candidates}
                    onChange={value => setCategories(current => ({ ...current, candidates: value }))} />
                {candidateList}
            </div>
        </div>
    );

    // 아래 조각들은 날짜가 있을 때만 씁니다. (day 가 null 이면 null)
    const changeCategory = (value: string[]) => {
        setCategories(current => ({ ...current, [view]: value }));
        setFocusRequest(null);
    };
    const heading = (layout: 'desktop' | 'phone' | 'regular') => day && <PlannerHeading day={day} candidates={view === 'candidates'} tripTitle={trip.title} layout={layout} timeZone={trip.timeZone}
        onEditDay={editable ? () => setDialog({ type: 'editDay', id: day.id }) : undefined}
        onAdd={editable ? () => setDialog({ type: view === 'candidates' ? 'pickCandidate' : 'pickStop' }) : undefined} />;

    /** 지도 (휴대폰: 영역을 꽉 채우는 fill 모드 + 바텀시트 높이만큼 아래 여백) */
    const tripMap = day && (
        <TripMap
            stops={visibleStops ?? day.stops}
            candidates={candidates}
            selectedId={selectedId}
            focusRequest={focusRequest}
            onSelect={onMapSelect}
            onStopDetail={openDetail}
            stopDetailOpen={Boolean(activeDetailId)}
            detailDockRef={detailDockRef}
            onCandidateDetail={id => openCandidateDetail(id, true)}
            variant={phoneLayout ? 'fill' : desktopLayout ? 'panel' : 'card'}
            bottomInset={bottomInset}
            routePanelOpen={sheet.routePanelOpen}
            onRoutePanelChange={open => {
                if (open && phoneLayout) sheet.setSnap('peek');
                sheet.setRoutePanelOpen(open);
            }}
            mapControlsHidden={phoneLayout && sheet.snap === 'full'}
            route={route}
            searchPins={searchPins}
        />
    );

    /** 비용 합계·주의 문구·여행 인원·안내 (넓은 화면은 지도 아래, 휴대폰은 바텀시트 목록 아래) */
    const dayInfo = day && !searchPins && (!editable || !reorder) && <DayInfoPanel day={day} trip={trip}
        onTravelersChange={editable ? editor.setTravelers : undefined} onEditInfo={editable ? () => setDialog({ type: 'info' }) : undefined} />;

    const schedule = day && <ScheduleList date={day.date} stops={visibleStops ?? day.stops}
        matchingIds={searchPins} routeResults={route.currentRoute?.results} selectedId={selectedId} onFocus={focusItem} onToggleDone={editable ? editor.toggleDone : undefined}
        onDetail={openDetail} />;

    const listSection = day && <TripListSection stops={day.stops} candidateCount={trip.candidates?.length ?? 0}
        layout={phoneLayout ? 'phone' : desktopLayout ? 'desktop' : 'regular'} view={view} onViewChange={next => {
            if (next === view) return;
            closeDetail();
            setView(next);
            resetList();
            setFocusRequest(null);
        }}
        search={search} onSearchChange={value => {
            setSearch(value);
            setFocusRequest(null);
        }} reorder={editable && reorder} toggleReorder={editable ? toggleReorder : undefined} reorderStops={reorderStops}
        category={category} onCategoryChange={changeCategory} onEditStop={openStopEdit} onDeleteStop={editor.deleteStop} candidates={candidateList} schedule={schedule} />;

    /** 모달 모음 (모든 구성 공통) */
    const dialogs = <><TripDialogs onOverviewDay={selectDay} dialog={dialog} open={setDialog} close={closeDialog} trip={trip} day={day}
        catalog={catalog} catalogLoading={catalogLoading} editable={editable} owner={owner} editor={editor}
        getTrip={getTrip} replace={replace} saveStatus={saveStatus} />
        {reportOpen && user && <NewPlaceReportDialog bias={visibleStops?.[0]} onClose={() => setReportOpen(false)} />}
    </>;
    const candidateIndex = detailCandidate ? listedCandidates.indexOf(detailCandidate) : -1;
    const detail = detailStop && day ? {
        id: detailStop.id,
        heading: <StopDetailHeading stop={detailStop} place={catalog.get(detailStop.id)} number={detailIndex + 1} total={visibleStops?.length ?? 0} date={day.date}
            onBack={() => closeUrlPanel('detail')} backRef={detailBackRef}
            onPrev={detailIndex > 0 ? () => openDetail(visibleStops![detailIndex - 1].id) : undefined}
            onNext={visibleStops && detailIndex < visibleStops.length - 1 ? () => openDetail(visibleStops[detailIndex + 1].id) : undefined} />,
        body: <StopDetailPanel key={detailStop.id} stop={{ ...detailStop, note: tripStopNote(detailStop, trip.candidates) }}
            place={catalog.get(detailStop.id)} loading={catalogLoading}
            linked={hasCatalogLink(detailStop)} canReport={Boolean(user)}
            date={day.date} currency={trip.currency} timeZone={trip.timeZone} checkedAt={trip.checkedAt}
            onEdit={editable ? () => openStopEdit(detailStop.id) : undefined} />,
    } : detailCandidate ? {
        id: detailCandidate.id,
        heading: <CandidateDetailHeading candidate={detailCandidate} place={catalog.get(detailCandidate.id)} scheduled={trip.days.some(item => isScheduledFrom(item.stops, detailCandidate.id))}
            number={candidateIndex + 1} total={listedCandidates.length} onBack={() => closeUrlPanel('detail')} backRef={detailBackRef}
            onPrev={candidateIndex > 0 ? () => openCandidateDetail(listedCandidates[candidateIndex - 1].id) : undefined}
            onNext={candidateIndex >= 0 && candidateIndex < listedCandidates.length - 1 ? () => openCandidateDetail(listedCandidates[candidateIndex + 1].id) : undefined} />,
        body: <CandidateDetailPanel key={detailCandidate.id} candidate={detailCandidate} place={catalog.get(detailCandidate.id)} loading={catalogLoading}
            linked={hasCatalogLink(detailCandidate)} currency={trip.currency} canReport={Boolean(user)}
            onSchedule={editable ? () => setDialog({ type: 'scheduleCandidate', id: detailCandidate.id }) : undefined}
            onEdit={editable ? () => setDialog({ type: 'editCandidate', id: detailCandidate.id }) : undefined} />,
    } : undefined;

    // ── PC: 왼쪽 일정 목록 / 오른쪽 지도. 전체 탭 없이 날짜별로 선택합니다. ──
    if (desktopLayout && day) {
        return <DesktopPlannerLayout header={header} dayTabs={dayTabs} scrollerRef={desktopScrollerRef} detail={detail} dockRef={detailDockRef}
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
                {!editable && <span className="shrink-0 rounded-md bg-sunken px-2 py-1 text-xs font-semibold text-muted">보기 전용</span>}
                {editable && syncState === 'conflict' && (
                    // 충돌을 '나중에'로 미뤘을 때만 보이는 알림 (눌러서 선택창 다시 열기)
                    <button type="button" className="shrink-0 rounded-full px-2.5 py-1.5 text-xs font-semibold text-danger underline" onClick={() => requestConflictPrompt(trip.id)}>
                        <TriangleAlert className="icon mr-0.5" />충돌
                    </button>
                )}
                <TripToolsMenu variant="phone" triggerClassName={PHONE_ICON_BUTTON} {...toolsMenuProps} />
            </header>
        );

        return <PhonePlannerLayout header={phoneHeader} dayTabs={dayTabs} heading={heading('phone')}
            map={tripMap} list={listSection} dayInfo={dayInfo} intro={introSection} dialogs={dialogs} detail={detail}
            snap={sheet.snap} onSnapChange={sheet.setSnap} onHeightsChange={sheet.setHeights} scrollerRef={sheet.scrollerRef} />;
    }

    // ── 일반 구성 (태블릿·PC, 또는 날짜가 없는 휴대폰) ──
    return <RegularPlannerLayout header={header} intro={introSection} dayTabs={dayTabs} empty={day ? undefined : noDays}
        heading={heading('regular')} map={tripMap} dayInfo={dayInfo} list={listSection} dialogs={dialogs} detail={detail} />;
}


