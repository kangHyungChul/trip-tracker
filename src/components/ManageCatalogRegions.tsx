import { useState, type FormEvent } from 'react';
import { useCatalogRegions } from '../hooks/useCatalogRegions';
import { errorMessage } from '../lib/errors';
import { getMemberClient } from '../lib/memberAuth';
import { Modal, ModalFooter, ModalHead } from './Modal';

export function ManageCatalogRegions({ onClose }: { onClose: () => void }) {
    const { regions, reload } = useCatalogRegions();
    const [parent, setParent] = useState('');
    const [label, setLabel] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [feedback, setFeedback] = useState('');

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const name = label.trim();
        if (!name || busy) return;
        setBusy(true);
        setError('');
        setFeedback('');
        try {
            const key = crypto.randomUUID();
            const client = await getMemberClient();
            const result = await client.from('catalog_regions').insert({
                id: parent ? parent + ':' + key : 'region-' + key, parent_id: parent || null, label: name,
            });
            if (result.error) throw result.error;
            await reload();
            setLabel('');
            setFeedback(parent ? '소지역을 등록했습니다.' : '대지역을 등록했습니다.');
        } catch (problem) {
            setError(errorMessage(problem, '지역을 등록하지 못했습니다.'));
        } finally {
            setBusy(false);
        }
    }

    function close() {
        if (!busy) onClose();
    }

    return <Modal open onClose={close} onCancel={close} labelledBy="catalog-regions-title">
        <ModalHead id="catalog-regions-title" title="지역 관리" onClose={close} />
        <form onSubmit={submit}>
            <fieldset disabled={busy} className="grid gap-3 p-5">
                <label className="place-field-label">등록할 구분
                    <select className="place-field" value={parent} onChange={event => { setParent(event.target.value); setFeedback(''); }}>
                        <option value="">대지역 추가</option>
                        {regions.map(region => <option key={region.key} value={region.key}>{region.label}에 소지역 추가</option>)}
                    </select>
                </label>
                <label className="place-field-label">{parent ? '소지역 이름' : '대지역 이름'}
                    <input className="place-field" required maxLength={80} value={label} onChange={event => { setLabel(event.target.value); setFeedback(''); }} />
                </label>
                {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                {feedback && <p role="status" className="text-sm text-accent-ink">{feedback}</p>}
                <ul className="max-h-48 divide-y divide-line overflow-auto rounded-lg border border-line px-3">
                    {regions.map(region => <li key={region.key} className="py-2 text-sm">
                        <strong>{region.label}</strong>
                        {region.areas.length > 0 && <p className="mt-1 text-xs text-muted">{region.areas.map(area => area.label).join(' · ')}</p>}
                    </li>)}
                </ul>
            </fieldset>
            <ModalFooter>
                <button type="button" className="btn btn-outline" disabled={busy} onClick={close}>닫기</button>
                <button type="submit" className="btn btn-primary" disabled={busy || !label.trim()}>{parent ? '소지역 추가' : '대지역 추가'}</button>
            </ModalFooter>
        </form>
    </Modal>;
}
