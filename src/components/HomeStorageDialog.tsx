import { LoadingSkeleton } from './LoadingSkeleton';
// 첫 화면의 저장·백업 모달: 저장 상태 안내, JSON 백업 파일을 여행으로 추가, 휴지통(삭제한 여행 복구).

import { errorMessage } from '../lib/errors';
import { useState, type ChangeEvent } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { readTripFile } from '../lib/backup';
import { isCloudEnabled, listDeletedTrips, purgeCloudTrip, restoreCloudTrip, type CloudRow } from '../lib/cloudTrips';
import { adoptRestored, markDirty } from '../lib/sync';
import { formatDateRange } from '../lib/tripSummary';
import { newId } from '../lib/trip';
import { canAddTrip, deleteTrip, listTripIds, MAX_TRIPS, writeTrip } from '../lib/tripStore';
import { useConfirm } from '../hooks/useConfirm';
import { useToast } from '../hooks/useToast';
import { useRunner } from '../hooks/useRunner';
import { Modal, ModalHead } from './Modal';

interface HomeStorageDialogProps {
    open: boolean;
    onClose: () => void;
    /** 여행 목록이 바뀌었을 때 (첫 화면 다시 읽기) */
    onChanged: () => void;
}

export function HomeStorageDialog(props: HomeStorageDialogProps) {
    return (
        <Modal open={props.open} onClose={props.onClose} labelledBy="home-storage-heading">
            <Body {...props} />
        </Modal>
    );
}

const block = 'mb-[22px] border-b border-line pb-[22px] last:mb-0 last:border-0 last:pb-0';
const desc = 'text-[12px] text-muted';

function Body({ onClose, onChanged }: HomeStorageDialogProps) {
    const toast = useToast();
    const confirm = useConfirm();
    const { pending, run } = useRunner();
    const cloud = isCloudEnabled();
    /** 휴지통 목록 (아직 불러오지 않았으면 null) */
    const [deleted, setDeleted] = useState<CloudRow[] | null>(null);

    /** 백업은 회원 소유의 별도 여행으로 추가합니다. */
    const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
        const input = event.target;
        const file = input.files?.[0];
        if (!file) return;
        try {
            if (!canAddTrip()) throw new Error(`여행은 최대 ${MAX_TRIPS}개까지 저장할 수 있습니다.`);
            const trip = { ...await readTripFile(file), id: newId() };
            if (!writeTrip(trip)) throw new Error('기기 저장 공간이 부족합니다.');
            markDirty(trip.id);
            onChanged();
            toast(`'${trip.title}' 여행을 추가했습니다.`);
        } catch (error) {
            toast('불러오기 실패: ' + (errorMessage(error)));
        } finally {
            input.value = '';
        }
    };

    /** 휴지통 여행 복구: 클라우드에서 복구한 뒤 기기 캐시에도 넣습니다. */
    const restore = (row: CloudRow) =>
        run(`restore-${row.id}`, async () => {
            if (!row.trip) throw new Error('이 여행 데이터는 읽을 수 없습니다: ' + row.error);
            if (!listTripIds().includes(row.id) && !canAddTrip()) throw new Error(`여행은 최대 ${MAX_TRIPS}개까지 저장할 수 있습니다.`);
            const revision = await restoreCloudTrip(row.id);
            adoptRestored(row.trip, revision);
            setDeleted(current => current?.filter(item => item.id !== row.id) ?? null);
            onChanged();
            toast(`'${row.trip.title}' 여행을 복구했습니다.`);
        });

    const purge = (row: CloudRow) => run(`purge-${row.id}`, async () => {
        if (!await confirm({ title: '여행을 영구 삭제할까요?', message: `‘${row.trip?.title ?? row.id}’의 일정과 공유 정보가 삭제됩니다. 영구 삭제한 여행은 복구할 수 없습니다.`, confirmLabel: '영구 삭제', danger: true })) return;
        await purgeCloudTrip(row.id);
        deleteTrip(row.id);
        setDeleted(current => current?.filter(item => item.id !== row.id) ?? null);
        onChanged();
        toast('여행을 영구 삭제했습니다.');
    });

    return (
        <>
            <ModalHead id="home-storage-heading" title="저장과 백업" onClose={onClose} />
            <div className="px-[25px] py-[22px] max-phone:p-[18px]">
                <section className={block}>
                    <h3 className="mb-2 text-[16px] font-bold">자동 저장</h3>
                    <p className={desc}>
                        {cloud
                            ? '여행을 수정하면 자동으로 저장됩니다. 인터넷에 연결되어 있으면 다른 기기에서도 이어서 볼 수 있습니다.'
                            : '여행은 이 기기에 저장됩니다. 다른 기기로 옮기려면 백업 파일을 이용해 주세요.'}
                    </p>
                </section>

                <section className={block}>
                    <h3 className="mb-2 text-[16px] font-bold">백업 파일로 여행 추가</h3>
                    <p className={desc}>백업 파일을 내 계정에 새 여행으로 추가합니다.</p>
                    <label className="btn btn-outline mt-2">
                        <Upload className="icon" />백업 파일 불러오기
                        <input type="file" accept=".json,application/json" hidden onChange={importFile} />
                    </label>
                </section>

                {cloud && (
                    <section className={block}>
                        <h3 className="mb-2 text-[16px] font-bold">휴지통</h3>
                        <p className={desc}>최근 삭제한 내 여행 50개까지 복구하거나 영구 삭제할 수 있습니다.</p>
                        <button
                            type="button"
                            className="btn btn-outline mt-2"
                            disabled={!!pending}
                            onClick={() => run('list-deleted', async () => setDeleted(await listDeletedTrips()))}
                        >
                            {pending === 'list-deleted' ? (
                                '불러오는 중…'
                            ) : (
                                <>
                                    <Trash2 className="icon" />삭제한 여행 보기
                                </>
                            )}
                        </button>
                        {pending === 'list-deleted' && <LoadingSkeleton label="삭제한 여행 불러오는 중" count={2} className="mt-2" />}
                        {deleted && pending !== 'list-deleted' && (
                            <ul className="my-3 list-none p-0">
                                {deleted.length === 0 && <li className={desc}>휴지통이 비어 있습니다.</li>}
                                {deleted.map(row => (
                                    <li key={row.id} className="mb-2 flex flex-wrap items-center gap-3 rounded-[10px] border border-line px-3 py-2.5">
                                        <div className="min-w-0 flex-1">
                                            <strong className="block truncate text-[13px]">{row.trip?.title ?? row.id}</strong>
                                            <small className="text-[11px] text-muted">
                                                {row.trip ? `${formatDateRange(row.trip) || '날짜 미정'} · ${row.trip.days.length}일 · ` : '읽을 수 없음 · '}
                                                {row.deletedAt ? `${new Date(row.deletedAt).toLocaleString('ko-KR')} 삭제` : ''}
                                            </small>
                                        </div>
                                        <button
                                            type="button"
                                            className="btn btn-outline shrink-0"
                                            disabled={!!pending || !row.trip}
                                            onClick={() => void restore(row)}
                                        >
                                            복구
                                        </button>
                                        <button type="button" className="btn btn-danger shrink-0" disabled={!!pending} onClick={() => void purge(row)}>
                                            영구 삭제
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                )}
            </div>
        </>
    );
}
