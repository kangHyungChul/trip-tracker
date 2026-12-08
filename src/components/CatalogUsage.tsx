import { useState } from 'react';
import { readCatalogPlaceUsage, type CatalogPlaceUsage } from '../lib/catalogAdmin';
import { errorMessage } from '../lib/errors';

export function CatalogUsage({ id }: { id: string }) {
    const [usage, setUsage] = useState<CatalogPlaceUsage>();
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    async function load() {
        setBusy(true);
        setError('');
        try { setUsage(await readCatalogPlaceUsage(id)); }
        catch (problem) { setError(errorMessage(problem, '사용처를 확인하지 못했습니다.')); }
        finally { setBusy(false); }
    }
    return <div className="grid gap-2">
        <button type="button" className="btn btn-outline justify-self-start" disabled={busy} onClick={() => void load()}>
            {busy ? '확인 중…' : usage ? '사용처 다시 확인' : '장소 사용처 확인'}
        </button>
        {usage && <p role="status" className="text-sm text-muted">여행 {usage.trips}개 · 일정 {usage.stops}건 · 후보 {usage.candidates}건 · 북마크 {usage.bookmarks}건</p>}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>;
}
