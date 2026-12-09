import { useMemo, useState } from 'react';
import { Clipboard, ClipboardCheck } from 'lucide-react';
import { catalogResearchPrompt } from '../lib/catalogResearchPrompt';
import type { CatalogRegionFilter, Region } from '../lib/catalogRegions';
import type { CatalogCategoryGroup } from '../lib/placeCategories';
import { Modal, ModalFooter, ModalHead } from './Modal';

export function CatalogResearchPromptDialog({ regions, categories, initial, onClose }: {
    regions: readonly Region[];
    categories: readonly CatalogCategoryGroup[];
    initial: CatalogRegionFilter;
    onClose: () => void;
}) {
    const [regionId, setRegionId] = useState(() => regions.some(item => item.key === initial.region)
        ? initial.region : regions.length === 1 ? regions[0].key : '');
    const [area, setArea] = useState(initial.area);
    const [priority, setPriority] = useState('');
    const [conditions, setConditions] = useState('');
    const [copy, setCopy] = useState<'ok' | 'error'>();
    const region = regions.find(item => item.key === regionId);
    const scope = region?.areas.some(item => item.key === area) ? area : '';
    const prompt = useMemo(() => region ? catalogResearchPrompt({ region, area: scope, categories, priority, conditions }) : '',
        [region, scope, categories, priority, conditions]);

    async function copyPrompt() {
        try {
            await navigator.clipboard.writeText(prompt);
            setCopy('ok');
        } catch {
            setCopy('error');
        }
    }

    return <Modal open size="wide" onClose={onClose} labelledBy="catalog-research-title">
        <ModalHead id="catalog-research-title" title="장소 조사 프롬프트" onClose={onClose} />
        <div className="grid min-w-0 items-start gap-5 p-4 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
            <fieldset className="grid min-w-0 gap-3">
                <legend className="mb-2 text-sm font-semibold">조사 범위</legend>
                <label className="place-field-label">대지역
                    <select className="place-field min-h-11" value={regionId} onChange={event => {
                        setRegionId(event.target.value); setArea(''); setCopy(undefined);
                    }}>
                        <option value="">{regions.length ? '대지역 선택' : '등록된 대지역 없음'}</option>
                        {regions.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
                    </select>
                </label>
                <label className="place-field-label">소지역
                    <select className="place-field min-h-11" value={scope} disabled={!region?.areas.length} onChange={event => {
                        setArea(event.target.value); setCopy(undefined);
                    }}>
                        <option value="">전체 소지역</option>
                        {region?.areas.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
                    </select>
                </label>
                <label className="place-field-label">조사 우선순위 (선택)
                    <input className="place-field min-h-11" maxLength={300} placeholder="예: 식당·쇼핑 위주"
                        value={priority} onChange={event => { setPriority(event.target.value); setCopy(undefined); }} />
                </label>
                <label className="place-field-label">여행 조건 (선택)
                    <textarea className="place-field" rows={2} maxLength={500} placeholder="예: 12월 말, 도보·대중교통"
                        value={conditions} onChange={event => { setConditions(event.target.value); setCopy(undefined); }} />
                </label>
                <p className="text-xs text-muted">등록된 카테고리 {categories.length}개의 이름과 ID가 포함됩니다.</p>
            </fieldset>
            <div className="grid min-w-0 gap-2">
                <label htmlFor="catalog-research-prompt" className="text-sm font-semibold">생성된 프롬프트</label>
                <textarea id="catalog-research-prompt" className="place-field min-h-52 w-full resize-y text-sm leading-relaxed md:min-h-96"
                    readOnly value={prompt} placeholder={!region ? '대지역을 선택하면 프롬프트가 생성됩니다.' : '등록된 카테고리가 필요합니다.'} />
                <p className="text-sm text-muted">복사한 프롬프트를 외부 AI에 붙여넣고, 받은 결과는 JSON 가져오기에서 검토하세요.</p>
                {copy && <p role={copy === 'ok' ? 'status' : 'alert'} className={copy === 'ok' ? 'text-sm text-primary-ink' : 'text-sm text-danger'}>
                    {copy === 'ok' ? '프롬프트를 복사했습니다.' : '자동으로 복사하지 못했습니다. 생성된 텍스트를 직접 선택해 복사해 주세요.'}
                </p>}
            </div>
        </div>
        <ModalFooter>
            <button type="button" className="btn btn-primary min-h-11" disabled={!prompt} onClick={() => void copyPrompt()}>
                {copy === 'ok' ? <ClipboardCheck className="size-4" aria-hidden="true" /> : <Clipboard className="size-4" aria-hidden="true" />}
                프롬프트 복사
            </button>
        </ModalFooter>
    </Modal>;
}
