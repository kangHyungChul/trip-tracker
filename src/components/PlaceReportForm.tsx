import { useState, type FormEvent } from 'react';
import { errorMessage } from '../lib/errors';
import { safeURL } from '../lib/links';
import { reportReasons, submitCatalogReport, submitMapPlaceReport, type CatalogReportReason } from '../lib/catalogWorkspace';
import { isLatLng, parseCoordinateFields, type LatLng } from '../lib/coordinates';
import type { CatalogPlace } from '../lib/placeCatalog';
import { Modal, ModalHead } from './Modal';
import { PlaceRegistrationFields } from './PlaceRegistrationFields';

function ReportForm({ place, bias, onBusy }: { place?: CatalogPlace; bias?: LatLng; onBusy?: (busy: boolean) => void }) {
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState<{ text: string; ok: boolean }>();
    const [reason, setReason] = useState<CatalogReportReason>('location');
    const isNew = !place;
    const usesMap = isNew || reason === 'location';

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy) return;
        const form = event.currentTarget;
        const values = new FormData(form);
        const text = (key: string) => String(values.get(key) ?? '').trim();
        setBusy(true);
        onBusy?.(true);
        setStatus(undefined);
        try {
            if (usesMap) {
                if (values.has('location_pending')) throw new Error('지도 정보 조회가 끝난 뒤 제보해 주세요.');
                const name = text('name');
                const address = text('address');
                const url = text('url');
                const position = parseCoordinateFields(text('lat'), text('lng'));
                if (!position && (text('lat') || text('lng'))) throw new Error('위도와 경도를 확인해 주세요.');
                if (isNew && (!name || (!position && !address && !url))) throw new Error('장소 이름과 위치를 입력해 주세요.');
                if (url && !safeURL(url)) throw new Error('올바른 지도 링크를 입력해 주세요.');
                await submitMapPlaceReport(place ? { placeId: place.id } : { name }, address, url, text('note'), position);
            } else await submitCatalogReport(place.id, reason, text('note'));
            setStatus({ text: isNew ? '신규 장소 제보를 접수했습니다. 관리자가 확인합니다.' : '오류 제보를 접수했습니다.', ok: true });
        } catch (problem) {
            setStatus({ text: errorMessage(problem, '제보를 보내지 못했습니다.'), ok: false });
        } finally {
            setBusy(false);
            onBusy?.(false);
        }
    }

    if (status?.ok) return <div className="grid gap-2">
        <p role="status" className="rounded-lg bg-primary-soft p-3 text-sm text-primary-ink">{status.text}</p>
        {!isNew && <button type="button" className="btn btn-outline justify-self-start" onClick={() => {
            setReason('location');
            setStatus(undefined);
        }}>다른 오류 제보</button>}
    </div>;

    return <form className="grid gap-3 text-sm" onSubmit={event => void submit(event)}>
        <fieldset className="grid min-w-0 gap-3" disabled={busy}>
            {!isNew && <label className="grid gap-1">제보 유형<select name="reason" className="place-field" value={reason} onChange={event => {
                setReason(event.target.value as CatalogReportReason); setStatus(undefined);
            }}>
                {Object.entries(reportReasons).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
            </select></label>}
            {usesMap && <>
                <PlaceRegistrationFields reportMode={isNew ? 'new' : 'location'} bias={bias} initial={place ? {
                    name: place.name, category: place.category, lat: null, lng: null,
                } : undefined} />
                <details className="text-sm">
                    <summary className="cursor-pointer font-medium text-muted">지도 링크만 첨부</summary>
                    <label className="mt-2 grid gap-1">지도 링크
                        <input className="place-field" name="url" type="url" maxLength={2000} placeholder="https://…" />
                    </label>
                </details>
            </>}
            <label className="grid gap-1">설명 (선택)<textarea name="note" maxLength={500} rows={3} /></label>
            <button className="btn btn-primary min-h-11 justify-self-start" disabled={busy}>{busy ? '보내는 중…' : '제보 보내기'}</button>
        </fieldset>
        {status && <p role="alert" className="text-danger">{status.text}</p>}
    </form>;
}

export function PlaceErrorReport({ place }: { place: CatalogPlace }) {
    const [started, setStarted] = useState(false);
    return <details className="rounded-xl border border-line p-3 text-sm" onToggle={event => {
        if (event.currentTarget.open) setStarted(true);
    }}>
        <summary className="cursor-pointer font-semibold">장소 정보 오류 제보</summary>
        {started && <div className="mt-3"><ReportForm place={place} bias={isLatLng(place) ? place : undefined} /></div>}
    </details>;
}

export function NewPlaceReportDialog({ onClose, bias }: { onClose: () => void; bias?: LatLng }) {
    const [busy, setBusy] = useState(false);
    const close = () => { if (!busy) onClose(); };
    return <Modal open onClose={close} onCancel={close} labelledBy="new-place-report-title">
        <ModalHead id="new-place-report-title" title="신규 장소 제보" onClose={close} />
        <div className="p-4"><ReportForm bias={bias} onBusy={setBusy} /></div>
    </Modal>;
}
