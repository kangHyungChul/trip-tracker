import { useState, type FormEvent } from 'react';
import { errorMessage } from '../lib/errors';
import { reportReasons, submitCatalogReport, submitNewPlaceReport, type CatalogReportReason } from '../lib/catalogWorkspace';
import { Modal, ModalHead } from './Modal';

function ReportForm({ placeId, initialName, onBusy }: { placeId?: string; initialName?: string; onBusy?: (busy: boolean) => void }) {
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState<{ text: string; ok: boolean }>();
    const isNew = placeId === undefined;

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
            if (isNew) {
                const name = text('name');
                const address = text('address');
                const url = text('url');
                if (!name || (!address && !url)) throw new Error('장소 이름과 주소 또는 지도 링크를 입력해 주세요.');
                if (url) {
                    const parsed = URL.canParse(url) ? new URL(url) : undefined;
                    if (!parsed || !['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) {
                        throw new Error('올바른 지도 링크를 입력해 주세요.');
                    }
                }
                await submitNewPlaceReport(name, address, url, text('note'));
            } else {
                await submitCatalogReport(placeId, text('reason') as CatalogReportReason, text('note'));
            }
            form.reset();
            setStatus({ text: isNew ? '신규 장소 제보를 접수했습니다. 관리자가 확인합니다.' : '오류 제보를 접수했습니다.', ok: true });
        } catch (problem) {
            setStatus({ text: errorMessage(problem, '제보를 보내지 못했습니다.'), ok: false });
        } finally {
            setBusy(false);
            onBusy?.(false);
        }
    }

    return <form className="grid gap-3 text-sm" onSubmit={event => void submit(event)}>
        <fieldset className="grid min-w-0 gap-3" disabled={busy}>
            {isNew ? <>
                <label className="grid gap-1">장소 이름
                    <input className="place-field" name="name" maxLength={250} required defaultValue={initialName} />
                </label>
                <p className="text-xs text-muted">주소와 지도 링크 중 하나 이상을 입력해 주세요.</p>
                <label className="grid gap-1">주소
                    <input className="place-field" name="address" maxLength={500} />
                </label>
                <label className="grid gap-1">지도 링크
                    <input className="place-field" name="url" type="url" maxLength={2000} placeholder="https://…" />
                </label>
            </> : <label className="grid gap-1">제보 유형<select name="reason" className="place-field">
                {Object.entries(reportReasons).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
            </select></label>}
            <label className="grid gap-1">설명 (선택)<textarea name="note" maxLength={500} rows={3} /></label>
            <button className="btn btn-primary min-h-11 justify-self-start" disabled={busy}>{busy ? '보내는 중…' : '제보 보내기'}</button>
        </fieldset>
        {status && <p role={status.ok ? 'status' : 'alert'} className={status.ok ? 'text-muted' : 'text-danger'}>{status.text}</p>}
    </form>;
}

export function PlaceErrorReport({ placeId }: { placeId: string }) {
    return <details className="rounded-xl border border-line p-3 text-sm">
        <summary className="cursor-pointer font-semibold">장소 정보 오류 제보</summary>
        <div className="mt-3"><ReportForm placeId={placeId} /></div>
    </details>;
}

export function NewPlaceReportDialog({ onClose, initialName }: { onClose: () => void; initialName?: string }) {
    const [busy, setBusy] = useState(false);
    const close = () => { if (!busy) onClose(); };
    return <Modal open onClose={close} onCancel={close} labelledBy="new-place-report-title" size="small">
        <ModalHead id="new-place-report-title" title="신규 장소 제보" onClose={close} />
        <div className="p-4"><ReportForm initialName={initialName} onBusy={setBusy} /></div>
    </Modal>;
}
