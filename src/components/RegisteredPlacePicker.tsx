import { matchesPlaceSearch, placeSearchKeyword } from '../lib/placeSearchText';
import { useEffect, useMemo, useState } from 'react';
import type { Candidate } from '../types';
import { catalogPlaceMarker, findPlacesByRegion, type CatalogPlace } from '../lib/placeCatalog';
import { errorMessage } from '../lib/errors';
import { categoryMatches } from '../lib/placeCategories';
import { PlaceCategoryChips } from './PlaceCategoryChips';
import { memberAuthConfigured } from '../lib/memberAuth';
import { LoadingSkeleton } from './LoadingSkeleton';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';
import { CatalogPlacesMap } from './CatalogPlacesMap';
import { CatalogPlaceDetail } from './CatalogPlaceDetail';
import { CatalogRegionFilters } from './CatalogRegionFilters';
import { ALL_CATALOG_REGIONS, matchesCatalogRegion, type CatalogRegionFilter } from '../lib/catalogRegions';

export function RegisteredPlacePicker({ candidates, initialRegion, onCatalog, onCandidate, target = 'schedule' }:  {
    candidates: Candidate[];
    initialRegion?: CatalogRegionFilter;
    onCatalog: (place: CatalogPlace) => void;
    target?: 'schedule' | 'candidate';
    onCandidate: (id: string) => void;
}) {
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('');
    const [region, setRegion] = useState(initialRegion ?? ALL_CATALOG_REGIONS);
    const [results, setResults] = useState<CatalogPlace[]>([]);
    const [pending, setPending] = useState(memberAuthConfigured);
    const [error, setError] = useState('');
    const [selectedId, setSelectedId] = useState('');
    const [focusVersion, setFocusVersion] = useState(0);
    const keyword = placeSearchKeyword(query);
    const selectedPlace = results.find(place => 'catalog:' + place.id === selectedId);
    const local = useMemo(() => candidates.filter(place => !place.id.startsWith('catalog-') && categoryMatches(place.category, category) &&
        matchesCatalogRegion(place, region) && matchesPlaceSearch(keyword, [place.name, place.query, place.localQuery ?? ''])), [candidates, category, keyword, region]);
    const mapPlaces = useMemo(() => [
        ...local.map(place => ({
            id: 'candidate:' + place.id, name: place.name, category: place.category, lat: place.lat, lng: place.lng, icon_color: place.iconColor,
        })),
        ...(!pending ? results.map(place => ({ ...place, id: 'catalog:' + place.id })) : []),
    ], [local, pending, results]);
    useEffect(() => {
        if (!memberAuthConfigured) return;
        let active = true;
        const timer = window.setTimeout(() => {
            void findPlacesByRegion(keyword, category, region).then(rows => {
                if (!active) return;
                setResults(rows.map(row => row.place));
                setError('');
            }).catch(problem => {
                if (active) {
                    setResults([]);
                    setError(errorMessage(problem, '장소를 불러오지 못했습니다.'));
                }
            }).finally(() => { if (active) setPending(false); });
        }, 250);
        return () => { active = false; window.clearTimeout(timer); };
    }, [keyword, category, region]);

    function focusPlace(id: string) {
        setSelectedId(id);
        setFocusVersion(version => version + 1);
    }

    if (selectedPlace && !pending) return <section className="grid gap-4 p-5" aria-label="선택한 공개 장소 정보">
        <button type="button" className="btn btn-text justify-self-start" onClick={() => setSelectedId('')}>← 장소 목록</button>
        <h3 className="text-lg font-semibold">{selectedPlace.name}</h3>
        <CatalogPlaceDetail place={selectedPlace} />
        <button type="button" className="btn btn-primary justify-self-end" disabled={target === 'schedule' && (selectedPlace.lat === null || selectedPlace.lng === null)}
            onClick={() => onCatalog(selectedPlace)}>{target === 'candidate' ? '후보에 추가' : '일정에 추가'}</button>
    </section>;

    return <div className="grid gap-3 p-5">
        <input type="search" aria-label="등록된 장소 검색" placeholder="장소 이름·현지어로 검색" value={query} onChange={event => {
            if (placeSearchKeyword(event.target.value) !== keyword) {
                setPending(memberAuthConfigured);
                setError('');
            }
            setQuery(event.target.value);
        }} />
        <PlaceCategoryChips ariaLabel="등록된 장소 카테고리" value={category} onChange={value => {
            setPending(memberAuthConfigured);
            setError('');
            setCategory(value);
        }} className="max-phone:flex-nowrap max-phone:overflow-x-auto" />
        <CatalogRegionFilters value={region} onChange={value => {
            setPending(memberAuthConfigured);
            setError('');
            setSelectedId('');
            setRegion(value);
        }} />
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="grid overflow-hidden rounded-xl border border-line sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <CatalogPlacesMap places={mapPlaces} selectedId={selectedId} onSelect={setSelectedId} focusVersion={focusVersion}
            label="등록된 장소 지도" className="h-56 sm:h-[min(53dvh,460px)]" />
        <div aria-label="등록된 장소 목록" className="max-h-[40dvh] overflow-y-auto border-t border-line p-2 sm:max-h-[min(53dvh,460px)] sm:border-t-0 sm:border-l">
            {target === 'schedule' && local.length > 0 && <PickerSection title="이 여행의 장소 후보">
                {local.map(place => <PickerRow key={place.id} name={place.name} category={place.category} color={place.iconColor}
                    active={selectedId === 'candidate:' + place.id} onSelect={() => focusPlace('candidate:' + place.id)} onAdd={() => onCandidate(place.id)} />)}
            </PickerSection>}
            {pending ? <LoadingSkeleton label="등록된 장소 불러오는 중" count={3} /> : memberAuthConfigured && (
                <PickerSection title="공개 장소">
                    {results.length ? results.map(place => (
                        <PickerRow key={place.id} name={place.name} {...catalogPlaceMarker(place)}
                            active={selectedId === 'catalog:' + place.id} onSelect={() => focusPlace('catalog:' + place.id)}
                            unavailable={target === 'schedule' && (place.lat === null || place.lng === null)} target={target} onAdd={() => onCatalog(place)} />
                    )) : !error && <li className="py-2 text-sm text-muted">검색 결과가 없습니다.</li>}
                </PickerSection>
            )}
            {!memberAuthConfigured && !local.length && <p className="text-sm text-muted">등록된 장소가 없습니다.</p>}
        </div>
        </div>
    </div>;
}

function PickerSection({ title, children }: { title: string; children: React.ReactNode }) {
    return <section className="mb-3"><h3 className="px-1 py-1 text-sm font-semibold">{title}</h3>
        <ul className="divide-y divide-line">{children}</ul></section>;
}

function PickerRow({ name, category, color, unavailable, active, onSelect, onAdd, target = 'schedule' }:  {
    name: string;
    category: CatalogPlace['category'];
    color?: string;
    target?: 'schedule' | 'candidate';
    unavailable?: boolean;
    active: boolean;
    onSelect: () => void;
    onAdd: () => void;
}) {
    return <li className={`flex items-center gap-1 rounded-lg pr-2 ${active ? 'bg-light' : ''}`}>
        <button type="button" aria-pressed={active} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-bg" onClick={onSelect}>
            <PlaceCategoryIcon category={category} color={color} />
            <span className="min-w-0 break-words text-sm font-medium">{name}</span>
        </button>
        {unavailable ? <span className="shrink-0 text-xs text-muted">좌표 없음</span>
            : <button type="button" className="btn btn-outline btn-mini shrink-0" aria-label={name + (target === 'candidate' ? ' 후보에 추가' : ' 일정에 추가')} onClick={onAdd}>추가</button>}
    </li>;
}

