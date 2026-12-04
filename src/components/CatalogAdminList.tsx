import { useLayoutEffect, useRef } from 'react';
import { Pencil } from 'lucide-react';
import type { groupCatalogPlaces } from '../lib/catalogRegions';
import { catalogPlaceMarker, type PlaceDraft } from '../lib/placeCatalog';
import { placeCategoryLabel } from '../lib/placeCategories';
import type { CatalogPublication } from '../lib/catalogPublication';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';

export const publicationLabels = { draft: '비공개 초안', published: '공개 중', pending: '공개 대기' };

export function CatalogAdminList({ groups, selection, publications, busy, reveal, onSelect, onEdit }: {
    groups: ReturnType<typeof groupCatalogPlaces<PlaceDraft>>;
    selection: string;
    publications: ReadonlyMap<string, CatalogPublication>;
    busy: boolean;
    reveal: number;
    onSelect: (id: string) => void;
    onEdit: (id: string) => void;
}) {
    const selectedRow = useRef<HTMLLIElement>(null);
    useLayoutEffect(() => {
        if (reveal) selectedRow.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }, [reveal]);
    return (
        <ul className="max-h-[55dvh] min-h-0 flex-1 divide-y divide-line overflow-y-auto lg:max-h-none">
            {groups.map(group => <li key={group.label}>
                <h3 className="sticky top-0 z-10 border-b border-line bg-bg px-3 py-2 text-xs font-semibold text-muted">
                    {group.label} <span className="tabular-nums">· {group.places.length}</span>
                </h3>
                <ul className="divide-y divide-line">
                    {group.places.map(item => <li key={item.id} ref={selection === item.id ? selectedRow : undefined} className="flex scroll-mt-9 items-center gap-1 pr-2">
                        <button type="button" aria-pressed={selection === item.id} disabled={busy}
                            className={`flex min-w-0 flex-1 items-center gap-3 border-l-2 px-3 py-3 text-left hover:bg-bg ${selection === item.id ? 'border-green bg-light' : 'border-transparent'}`}
                            onClick={() => onSelect(item.id)}>
                            <PlaceCategoryIcon {...catalogPlaceMarker(item)} />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold">{item.name}</span>
                                <span className="block truncate text-xs text-muted">{placeCategoryLabel(item.category)}{item.local_name && ' · ' + item.local_name}</span>
                            </span>
                            <PublicationStatus state={publications.get(item.id) ?? 'draft'} />
                        </button>
                        <button type="button" className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-bg"
                            aria-label={item.name + ' 편집'} title="장소 편집" disabled={busy}
                            onClick={() => onEdit(item.id)}><Pencil className="size-4" aria-hidden="true" /></button>
                    </li>)}
                </ul>
            </li>)}
        </ul>
    );
}

export function PublicationStatus({ state }: { state: CatalogPublication }) {
    const tone = state === 'published' ? 'bg-light text-accent-ink' : state === 'pending' ? 'bg-amber-100 text-amber-900' : 'bg-bg text-muted';
    return <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${tone}`}>{publicationLabels[state]}</span>;
}
