// 첫 화면: 여행 목록(카드) + 새 여행 만들기 + 백업·휴지통.
// 목록은 기기 캐시를 먼저 보여주고, Supabase 와 동기화(syncAll)가 끝나면 다시 읽습니다.

import { errorMessage } from '../lib/errors';
import { useEffect, useState } from 'react';
import { Bookmark, CalendarDays, Check, Cloud, Ellipsis, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { Dropdown } from '../components/Dropdown';
import { LoadingSkeleton } from '../components/LoadingSkeleton';
import { AppHeader, headerButton, headerIconButton } from '../components/AppHeader';
import { HomeStorageDialog } from '../components/HomeStorageDialog';
import { TripInfoDialog, tripInfoOf, type TripInfo } from '../components/TripInfoDialog';
import { NewTripDialog } from '../components/NewTripDialog';
import { downloadText, exportTrip } from '../lib/backup';
import { isCloudEnabled } from '../lib/cloudTrips';
import { isTripOwner, tripPermission } from '../lib/tripStore';
import { discardBlockedTrip, markDirty, onSyncEvent, removeTrip, syncAll } from '../lib/sync';
import { createTrip, validateTrip } from '../lib/trip';
import { readMeta } from '../lib/syncMetadata';
import { countItems, formatDateRange } from '../lib/tripSummary';
import { canAddTrip, deleteTrip, MAX_TRIPS, readAllTrips, readTrip, writeTrip, type StoredTrip } from '../lib/tripStore';
import { useConfirm } from '../hooks/useConfirm';
import { goTrip, useUrlJson } from '../hooks/useHashRoute';
import { useToast } from '../hooks/useToast';

/** 클라우드 목록 동기화 상태: 진행 중 / 완료 / 실패(사유) */
type CloudSync = { state: 'syncing' } | { state: 'done' } | { state: 'failed'; message: string };

export function HomePage() {
    const toast = useToast();
    const confirm = useConfirm(); // 앱 자체 확인창
    const cloud = isCloudEnabled();
    // 기기 캐시의 모든 여행 (손상된 여행도 안내를 위해 포함)
    const [entries, setEntries] = useState<StoredTrip[]>(readAllTrips);
    const [cloudSync, setCloudSync] = useState<CloudSync>({ state: cloud ? 'syncing' : 'done' });
    const [newOpen, setNewOpen] = useState(false);
    const [storageOpen, setStorageOpen] = useState(false);
    useEffect(() => {
        const clear = () => { setNewOpen(false); setStorageOpen(false); };
        window.addEventListener('trip-history-navigation', clear);
        return () => window.removeEventListener('trip-history-navigation', clear);
    }, []);
    const refresh = () => setEntries(readAllTrips());

    useEffect(() => {
        document.title = 'TRIP TRACKER';
    }, []);

    // 화면을 열 때 클라우드 목록과 맞춘 뒤 다시 읽습니다. (다른 기기에서 추가·수정·삭제한 여행 반영)
    useEffect(() => {
        if (!cloud) return;
        let cancelled = false;
        syncAll()
            .then(() => !cancelled && setCloudSync({ state: 'done' }))
            .catch(error => !cancelled && setCloudSync({ state: 'failed', message: errorMessage(error) }))
            .finally(() => !cancelled && setEntries(readAllTrips()));
        return () => {
            cancelled = true;
        };
    }, [cloud]);

    // 동기화로 기기 캐시가 바뀌거나(remote), 다른 탭에서 여행을 바꾸면(storage) 목록을 다시 읽습니다.
    useEffect(() => {
        const off = onSyncEvent(event => {
            if (event.type === 'remote' || event.type === 'access-blocked' || event.type === 'permission') setEntries(readAllTrips());
        });
        const onStorage = (event: StorageEvent) => {
            if (event.key === null || event.key.startsWith('trip-tracker:')) setEntries(readAllTrips());
        };
        window.addEventListener('storage', onStorage);
        return () => {
            off();
            window.removeEventListener('storage', onStorage);
        };
    }, []);

    const create = (title: string, baseRegion: Parameters<typeof createTrip>[1], start: string, end: string) => {
        if (!canAddTrip()) {
            toast(`여행은 최대 ${MAX_TRIPS}개까지 저장할 수 있습니다.`);
            return;
        }
        const trip = createTrip(title, baseRegion, start, end);
        if (!writeTrip(trip)) toast('저장 공간이 부족해 현재 화면에서만 임시로 보관됩니다. 여행을 백업 파일로 내려받아 주세요.');
        markDirty(trip.id); // Supabase 업로드 예약
        setNewOpen(false);
        goTrip(trip.id); // 바로 새 여행 화면으로 이동
    };

    const [editId, setEditId] = useUrlJson<string | undefined>('edit', undefined, value => typeof value === 'string');
    const editing = entries.find(entry => entry.id === editId && entry.status === 'ok');
    const saveInfo = (info: TripInfo) => {
        if (!editId || tripPermission(editId) === 'viewer' || readMeta(editId)?.accessBlocked) {
            toast('이 여행을 편집할 수 없습니다.');
            setEditId(undefined);
            return;
        }
        const stored = readTrip(editId);
        if (stored.status !== 'ok') { setEditId(undefined); refresh(); return; }
        try {
            const trip = validateTrip({ ...stored.trip, ...info, updatedAt: new Date().toISOString() });
            const saved = writeTrip(trip);
            markDirty(trip.id);
            setEditId(undefined);
            refresh();
            toast(saved ? '여행 정보를 저장했습니다.' : '기기 공간이 부족해 온라인 저장을 시도합니다.');
        } catch (problem) {
            toast(errorMessage(problem, '여행 정보를 저장하지 못했습니다.'));
        }
    };
    const remove = async (id: string, title: string) => {
        if (readMeta(id)?.accessBlocked) {
            if (!await confirm({ title: '이 기기의 여행 사본을 삭제할까요?', danger: true, confirmLabel: '기기 사본 삭제',
                message: '이 기기에만 보관된 변경사항을 지웁니다. 변경 내용을 보관하려면 먼저 여행 백업을 내려받아 주세요.' })) return;
            if (discardBlockedTrip(id)) {
                refresh();
                toast('기기의 여행 사본을 삭제했습니다.');
            } else {
                refresh();
                toast('여행의 상태가 바뀌었습니다. 목록에서 다시 확인해 주세요.');
            }
            return;
        }
        // 손상된 기기 사본은 기기에서만 지웁니다. (클라우드에 정상 사본이 있을 수 있으므로 휴지통으로 보내지 않음)
        if (readTrip(id).status !== 'ok') {
            if (!(await confirm({ title: '손상된 기기 사본을 삭제할까요?', message: '필요하면 먼저 ‘원본 내려받기’로 보관하세요.', confirmLabel: '삭제', danger: true }))) return;
            deleteTrip(id);
            refresh();
            void syncAll().then(refresh, () => {}); // 클라우드에 정상 사본이 있으면 다시 받아 옴
            return;
        }
        const ok = await confirm({
            title: `'${title}' 여행을 삭제할까요?`,
            message: cloud
                ? '날짜·일정·장소 후보가 모두 삭제되며, 공동 편집자의 여행 목록에서도 사라집니다.\n첫 화면 ‘백업·휴지통 → 휴지통’에서 복구할 수 있습니다.'
                : '이 기기에서 날짜·일정·장소 후보가 모두 삭제되며 되돌릴 수 없습니다.',
            confirmLabel: '여행 삭제',
            danger: true,
        });
        if (!ok) return;
        await removeTrip(id); // 기기에서 바로 지우고, 클라우드는 휴지통으로 (오프라인이면 연결 후 반영)
        refresh();
        toast('여행을 삭제했습니다.');
    };

    return (
        <>
            <AppHeader>
                <button type="button" className={headerButton + ' max-phone:hidden'} onClick={() => setStorageOpen(true)}><Cloud className="size-4 shrink-0" />백업·휴지통</button>
                <button type="button" className={headerIconButton + ' phone:hidden'} onClick={() => setStorageOpen(true)} aria-label="백업·휴지통"><Cloud className="size-5 shrink-0" /></button>
            </AppHeader>

            <main className="px-6 pb-16 max-phone:px-4">
                <section className="flex flex-wrap items-end justify-between gap-4 pt-10 pb-6 max-phone:pt-6">
                    <div className="min-w-0">
                        <h1 className="m-0 flex items-baseline gap-2 text-3xl font-bold">나의 여행<span className="text-base font-semibold tabular-nums text-muted">{entries.length}</span></h1>
                        <p className="mt-2 max-w-[36em] text-sm text-muted">가고 싶은 곳을 모으고, 날짜별 동선을 짜 보세요.</p>
                        {/* 클라우드 동기화 상태 한 줄 */}
                        <p role="status" className="mt-2 flex items-center gap-1 text-xs text-muted">
                            {!cloud
                                ? '여행은 이 기기에 저장됩니다.'
                                : cloudSync.state === 'syncing'
                                  ? '여행 목록을 불러오는 중…'
                                  : cloudSync.state === 'failed'
                                    ? '연결이 끊겨 마지막으로 저장한 여행을 보여드립니다. 인터넷에 연결되면 최신 내용을 불러옵니다.'
                                    : (
                                        // 정상 연결: 문구 뒤에 초록 체크 SVG 아이콘
                                        <>
                                            <Check className="size-3.5 text-success" />모든 기기에 저장됨
                                        </>
                                    )}
                        </p>
                    </div>
                    <div className="flex shrink-0 gap-2"><a href="#/places" className="btn btn-outline lg:hidden">장소 탐색</a><button type="button" className="btn btn-primary" onClick={() => setNewOpen(true)}><Plus className="icon" />여행 만들기</button></div>
                </section>

                {entries.length === 0 ? (
                    cloudSync.state === 'syncing' ? <LoadingSkeleton label="여행 목록 불러오는 중" shape="cards" /> :
                        <div className="grid justify-items-center gap-3 rounded-xl border border-dashed border-line-strong px-6 py-12 text-center">
                            <p className="text-base font-semibold">아직 만든 여행이 없습니다</p>
                            <p className="text-sm text-muted">여행 이름과 지역을 정하면 날짜별로 장소를 채울 수 있습니다.</p>
                            <button type="button" className="btn btn-primary mt-1" onClick={() => setNewOpen(true)}><Plus className="icon" />첫 여행 만들기</button>
                        </div>
                ) : (
                    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4 p-0 max-phone:grid-cols-1">
                        {entries.map(entry => (
                            <li key={entry.id}>
                                <TripCard entry={entry} onDelete={remove} onEdit={setEditId} />
                            </li>
                        ))}
                    </ul>
                )}

            </main>

            

            {editing?.status === 'ok' && <TripInfoDialog key={editing.id} open info={tripInfoOf(editing.trip)} onClose={() => setEditId(undefined)} onSave={saveInfo} />}
            <NewTripDialog open={newOpen} onClose={() => setNewOpen(false)} onCreate={create} />
            <HomeStorageDialog open={storageOpen} onClose={() => setStorageOpen(false)} onChanged={refresh} />
        </>
    );
}

/** 여행 카드 1개 */
function TripCard({ entry, onDelete, onEdit }: { entry: StoredTrip; onDelete: (id: string, title: string) => void; onEdit: (id: string) => void }) {
    // 저장값을 읽지 못한 여행: 원문 내려받기·삭제만 제공
    if (entry.status !== 'ok') {
        return (
            <article className="h-full rounded-xl border border-warning-line bg-warning-soft p-5 text-xs text-warning">
                <strong className="block text-base">읽을 수 없는 여행</strong>
                <p className="my-2">여행 내용을 불러오지 못했습니다.</p>
                <p className="my-2">원본 파일을 내려받아 보관한 뒤 다시 불러와 주세요.</p>
                <div className="flex gap-2">
                    {entry.status === 'broken' && (
                        <button type="button" className="btn btn-outline" onClick={() => downloadText(`trip-tracker-raw-${entry.id}.json`, entry.raw)}>
                            원본 내려받기
                        </button>
                    )}
                    <button type="button" className="btn btn-danger" onClick={() => onDelete(entry.id, entry.id)}>삭제</button>
                </div>
            </article>
        );
    }
    const { trip } = entry;
    const accessBlocked = readMeta(trip.id)?.accessBlocked;
    const canEdit = !accessBlocked && tripPermission(trip.id) !== 'viewer';
    const canDelete = isTripOwner(trip.id) || accessBlocked;
    const range = formatDateRange(trip);
    const counts = countItems(trip);
    return (
        <article className="journey-card group relative flex h-full flex-col transition-colors">
            {/* 카드 전체를 여행 화면 링크로 (삭제 버튼은 링크 위에 따로 배치) */}
            <a href={`#/trip/${trip.id}`} className="flex min-w-0 flex-1 flex-col p-5 no-underline">
                <p className="mb-2 flex flex-wrap items-center gap-2 pr-10 text-sm font-medium text-muted"><span className="tabular-nums">{range || '날짜 미정'}</span>{!isTripOwner(trip.id) && <span className="rounded bg-primary-soft px-1.5 text-xs font-semibold text-primary-ink">공유받음</span>}</p>
                {accessBlocked && <p className="mb-1 text-xs font-semibold text-danger">기기에 보관된 미동기화 여행</p>}
                <h2 className="m-0 pr-8 text-xl leading-snug font-bold wrap-anywhere">{trip.title}</h2>
                {trip.companion && <p className="mt-1 text-sm text-muted">{trip.companion}</p>}
                {trip.tagline && <p className="mt-3 mb-0 line-clamp-2 text-sm text-muted">{trip.tagline}</p>}
                <div className="mt-auto pt-5">
                    <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-line pt-3 text-sm text-muted max-phone:gap-x-3">
                        <span className="flex items-center gap-1.5"><CalendarDays className="size-4 text-faint" />{trip.days.length}일</span>
                        <span className="flex items-center gap-1.5"><MapPin className="size-4 text-faint" />일정 {counts.stops}</span>
                        <span className="flex items-center gap-1.5"><Bookmark className="size-4 text-faint" />후보 {counts.candidates}</span>
                        {trip.updatedAt && <span className="ml-auto text-xs text-muted">{new Date(trip.updatedAt).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })} 수정</span>}
                    </div>
                </div>
            </a>
            {accessBlocked && <div className="px-5 pb-5"><button type="button" className="btn btn-outline btn-sm" onClick={() => exportTrip(trip)}>미동기화 여행 백업</button></div>}
            {(canEdit || canDelete) && <Dropdown label={trip.title + ' 더보기'} className="absolute top-3 right-3 z-20"
                triggerClassName="icon-btn"
                panelClassName="mt-1 w-44 rounded-xl border border-line bg-paper p-1.5 shadow-pop"
                trigger={<Ellipsis className="size-5" aria-hidden="true" />}>
                {close => <>
                    {canEdit && <button type="button" className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium hover:bg-bg" onClick={() => {
                        close();
                        onEdit(trip.id);
                    }}><Pencil className="size-4" aria-hidden="true" />여행 편집</button>}
                    {canDelete && <button type="button" className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium text-danger hover:bg-danger-soft" onClick={() => {
                    close();
                    void onDelete(trip.id, trip.title);
                }}><Trash2 className="size-4" aria-hidden="true" />{accessBlocked ? '기기 사본 삭제' : '휴지통으로'}</button>}
                </>}
            </Dropdown>}
        </article>
    );
}
