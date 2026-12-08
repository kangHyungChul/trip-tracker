import { useLayoutEffect, useRef } from 'react';
import { Pencil } from 'lucide-react';
import type { groupCatalogPlaces } from '../lib/catalogRegions';
import { catalogPlaceMarker, type PlaceDraft } from '../lib/placeCatalog';
import { placeCategoryLabel } from '../lib/placeCategories';
import { publicationLabels, type CatalogPublication } from '../lib/catalogPublication';
import { CatalogRegionList } from './CatalogRegionList';
import { PlaceCategoryIcon } from './PlaceCategoryIcon';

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
        <CatalogRegionList groups={groups} className="min-h-0"
            renderPlace={item => <li key={item.id} ref={selection === item.id ? selectedRow : undefined} className="flex scroll-mt-9 items-center gap-1 pr-2">
                <button type="button" aria-pressed={selection === item.id} disabled={busy}
                    className={`flex min-w-0 flex-1 items-center gap-3 border-l-2 px-3 py-3 text-left hover:bg-bg ${selection === item.id ? 'border-primary bg-primary-soft' : 'border-transparent'}`}
                    onClick={() => onSelect(item.id)}>
                    <PlaceCategoryIcon {...catalogPlaceMarker(item)} />
                    <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{item.name}</span>
                        {item.short_description?.trim() && <span className="block truncate text-xs text-muted" title={item.short_description}>{item.short_description}</span>}
                        <span className="block truncate text-xs text-muted">{placeCategoryLabel(item.category)}{item.local_name && ' · ' + item.local_name}{item.closed_at && ' · 폐업'}</span>
                    </span>
                    <PublicationStatus state={publications.get(item.id) ?? 'draft'} />
                </button>
                <button type="button" className="grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-bg"
                    aria-label={item.name + ' 편집'} title="장소 편집" disabled={busy}
                    onClick={() => onEdit(item.id)}><Pencil className="size-4" aria-hidden="true" /></button>
            </li>} />
    );
}

export function PublicationStatus({ state }: { state: CatalogPublication }) {
    const tone = state === 'published' ? 'bg-primary-soft text-primary-ink' : state === 'pending' ? 'bg-warning-soft text-warning' : 'bg-bg text-muted';
    return <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-xs font-medium sm:px-2 sm:text-xs ${tone}`}>{publicationLabels[state]}</span>;
}
