import { useEffect, useState } from 'react';
import type { Candidate } from '../types';
import { catalogPlaceMarker, findCatalogPlaces, type CatalogPlace } from '../lib/placeCatalog';
import { errorMessage } from '../lib/errors';
import { categoryMatches } from '../lib/placeCategories';
import { PlaceCategoryOptions } from './PlaceCategoryOptions';
import { memberAuthConfigured } from '../lib/memberAuth';
import { LoadingSkeleton } from './LoadingSkeleton';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';

export function RegisteredPlacePicker({ candidates, onCatalog, onCandidate }: {
    candidates: Candidate[];
    onCatalog: (place: CatalogPlace) => void;
    onCandidate: (id: string) => void;
}) {
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('');
    const [results, setResults] = useState<CatalogPlace[]>([]);
    const [pending, setPending] = useState(memberAuthConfigured);
    const [error, setError] = useState('');
    const keyword = query.trim().toLocaleLowerCase('ko');
    const local = candidates.filter(place => !place.id.startsWith('catalog-') && categoryMatches(place.category, category) &&
        [place.name, place.query, place.localQuery ?? ''].some(text => text.toLocaleLowerCase('ko').includes(keyword)));
    useEffect(() => {
        if (!memberAuthConfigured) return;
        let active = true;
        const timer = window.setTimeout(() => {
            void findCatalogPlaces(keyword, category).then(rows => {
                if (!active) return;
                setResults(rows.map(row => row.place));
                setError('');
            }).catch(problem => {
                if (active) setError(errorMessage(problem, '장소를 불러오지 못했습니다.'));
            }).finally(() => { if (active) setPending(false); });
        }, 250);
        return () => { active = false; window.clearTimeout(timer); };
    }, [keyword, category]);

    return <div className="grid gap-3 p-5">
        <input type="search" aria-label="등록된 장소 검색" placeholder="장소 이름·현지어로 검색" value={query} onChange={event => {
            if (event.target.value.trim().toLocaleLowerCase('ko') !== keyword) {
                setPending(memberAuthConfigured);
                setError('');
            }
            setQuery(event.target.value);
        }} />
        <select aria-label="등록된 장소 카테고리" value={category} onChange={event => {
            setPending(memberAuthConfigured);
            setError('');
            setCategory(event.target.value);
        }}>
            <PlaceCategoryOptions all />
        </select>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="max-h-[48dvh] overflow-y-auto">
            {local.length > 0 && <PickerSection title="이 여행의 장소 후보">
                {local.map(place => <PickerRow key={place.id} name={place.name} category={place.category} color={place.iconColor} onAdd={() => onCandidate(place.id)} />)}
            </PickerSection>}
            {pending ? <LoadingSkeleton label="등록된 장소 불러오는 중" count={3} /> : memberAuthConfigured && (
                <PickerSection title="공개 장소">
                    {results.length ? results.map(place => (
                        <PickerRow key={place.id} name={place.name} {...catalogPlaceMarker(place)}
                            unavailable={place.lat === null || place.lng === null} onAdd={() => onCatalog(place)} />
                    )) : !error && <li className="py-2 text-sm text-muted">검색 결과가 없습니다.</li>}
                </PickerSection>
            )}
            {!memberAuthConfigured && !local.length && <p className="text-sm text-muted">등록된 장소가 없습니다.</p>}
        </div>
    </div>;
}

function PickerSection({ title, children }: { title: string; children: React.ReactNode }) {
    return <section className="mb-3"><h3 className="px-1 py-1 text-sm font-semibold">{title}</h3>
        <ul className="divide-y divide-line">{children}</ul></section>;
}

function PickerRow({ name, category, color, unavailable, onAdd }: {
    name: string;
    category: CatalogPlace['category'];
    color?: string;
    unavailable?: boolean;
    onAdd: () => void;
}) {
    return <li><button type="button" disabled={unavailable} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-bg" onClick={onAdd}>
        <PlaceCategoryIcon category={category} color={color} />
        <span className="min-w-0 flex-1 break-words text-sm font-medium">{name}</span>
        <span className="shrink-0 text-xs text-muted">{unavailable ? '좌표 없음' : '추가'}</span>
    </button></li>;
}

