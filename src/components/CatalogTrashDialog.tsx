import { useState } from 'react';
import { useConfirm } from '../hooks/useConfirm';
import { useToast } from '../hooks/useToast';
import { purgeCatalogPlace, readCatalogPlaceUsage, restoreCatalogPlace } from '../lib/catalogAdmin';
import { errorMessage } from '../lib/errors';
import type { PlaceDraft } from '../lib/placeCatalog';
import { Modal, ModalHead } from './Modal';

export function CatalogTrashDialog({ places, onClose, backTo, onChange }: {
    places: readonly PlaceDraft[];
    onClose: () => void;
    backTo?: string;
    onChange: () => Promise<void>;
}) {
    const confirm = useConfirm();
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const close = () => { if (!busy) onClose(); };

    async function act(place: PlaceDraft, purge: boolean) {
        setBusy(true);
        setError('');
        try {
            if (purge) {
                const usage = await readCatalogPlaceUsage(place.id);
                if (!await confirm({
                    title: `‘${place.name}’을(를) 영구 삭제할까요?`,
                    message: `연결된 여행 ${usage.trips}개 · 일정 ${usage.stops}건 · 후보 ${usage.candidates}건 · 북마크 ${usage.bookmarks}건\n일정과 후보는 직접 등록 장소로 바뀌며 기존 좌표와 메모는 보존됩니다. 북마크와 관리자 장소 레코드는 삭제되며 복구할 수 없습니다.`,
                    confirmLabel: '영구 삭제',
                    danger: true,
                })) return;
                await purgeCatalogPlace(place.id, usage);
            } else await restoreCatalogPlace(place.id);
            await onChange();
            toast(purge ? '장소를 영구 삭제했습니다.' : '장소를 복구했습니다.');
        } catch (problem) {
            setError(errorMessage(problem, '장소를 처리하지 못했습니다.'));
        } finally {
            setBusy(false);
        }
    }

    return <Modal open onClose={close} onCancel={close} labelledBy="catalog-trash-heading">
        <ModalHead id="catalog-trash-heading" title="장소 휴지통" onClose={close} backTo={backTo} />
        <div className="space-y-3 p-4">
            <p className="text-sm text-muted">복구하면 휴지통에 넣기 전 공개 상태로 돌아갑니다.</p>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            {!places.length && <p className="text-sm text-muted">휴지통이 비어 있습니다.</p>}
            <ul className="divide-y divide-line">
                {places.map(place => <li key={place.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div className="min-w-0">
                        <p className="break-words font-semibold">{place.name}</p>
                        {place.address && <p className="text-sm text-muted">{place.address}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void act(place, false)}>복구</button>
                        <button type="button" className="btn btn-outline text-danger" disabled={busy} onClick={() => void act(place, true)}>영구 삭제</button>
                    </div>
                </li>)}
            </ul>
        </div>
    </Modal>;
}
