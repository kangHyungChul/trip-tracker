import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, GripVertical, ImagePlus, X } from 'lucide-react';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { MAX_CATALOG_IMAGE_BYTES, MAX_CATALOG_IMAGES, signCatalogImages, type CatalogImage } from '../lib/catalogImages';

const imageKey = (image: CatalogImage) => 'path' in image ? image.path : image.preview;

/** 저장된 사진 경로 → 잠시 쓸 수 있는 주소. 주소가 5분 뒤 만료되므로 4분마다 새로 받습니다. 실패하면 빈 객체 */
function useSignedImageUrls(images: readonly CatalogImage[]) {
    const signatureKey = JSON.stringify(images.flatMap(image => 'path' in image ? [image.path] : []).sort());
    const [urls, setUrls] = useState<Record<string, string>>();
    useEffect(() => {
        const paths = JSON.parse(signatureKey) as string[];
        if (!paths.length) return;
        let active = true;
        const refresh = () => void signCatalogImages(paths).then(
            result => { if (active) setUrls(result); },
            () => { if (active) setUrls({}); },
        );
        refresh();
        const timer = window.setInterval(refresh, 240_000);
        return () => { active = false; window.clearInterval(timer); };
    }, [signatureKey]);
    return urls;
}

export function CatalogImageGallery({ images, name }: { images: readonly CatalogImage[]; name: string }) {
    if (!images.length) return null;
    return <Gallery key={JSON.stringify(images.map(imageKey))} images={images} name={name} />;
}

function Gallery({ images, name }: { images: readonly CatalogImage[]; name: string }) {
    const track = useRef<HTMLDivElement>(null);
    const [index, setIndex] = useState(0);
    const urls = useSignedImageUrls(images);

    function go(next: number) {
        const element = track.current;
        if (!element || next < 0 || next >= images.length) return;
        element.scrollTo({ left: next * element.clientWidth, behavior: 'instant' });
        setIndex(next);
    }

    return <section aria-label="장소 사진" className="grid min-w-0 gap-2">
        <div ref={track} aria-label="사진 넘기기" tabIndex={images.length > 1 ? 0 : undefined}
            className="flex snap-x snap-mandatory overflow-x-auto rounded-xl bg-sunken [scrollbar-width:none]"
            onScroll={event => {
                const element = event.currentTarget;
                if (element.clientWidth) {
                    const next = Math.round(element.scrollLeft / element.clientWidth);
                    setIndex(Math.max(0, Math.min(images.length - 1, next)));
                }
            }}
            onKeyDown={event => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                event.preventDefault();
                go(index + (event.key === 'ArrowRight' ? 1 : -1));
            }}>
            {images.map((image, position) => {
                const source = 'path' in image ? urls?.[image.path] : image.preview;
                return <div key={imageKey(image)} className="relative grid aspect-video w-full shrink-0 snap-start place-items-center overflow-hidden">
                    {source ? <img src={source} alt={name + ' 사진 ' + (position + 1)} className="absolute inset-0 size-full object-cover"
                        draggable={false} loading={position ? 'lazy' : 'eager'} />
                        : <span className="text-xs text-muted">{urls ? '사진을 표시할 수 없습니다.' : '사진 불러오는 중…'}</span>}
                </div>;
            })}
        </div>
        {images.length > 1 && <div className="flex items-center justify-center gap-3">
            <button type="button" className="icon-btn size-10" aria-label="이전 사진" disabled={index === 0} onClick={() => go(index - 1)}><ChevronLeft className="size-4" aria-hidden="true" /></button>
            <span aria-live="polite" className="text-xs tabular-nums text-muted">{index + 1} / {images.length}</span>
            <button type="button" className="icon-btn size-10" aria-label="다음 사진" disabled={index === images.length - 1} onClick={() => go(index + 1)}><ChevronRight className="size-4" aria-hidden="true" /></button>
        </div>}
    </section>;
}

/** 관리자 장소 사진 편집: 썸네일 격자 + 사진 추가 칸. 첫 번째 사진이 대표 사진입니다. */
export function CatalogImageManager({ images, name, disabled, onAdd, onRemove, onCover, onReorder }: {
    images: readonly CatalogImage[];
    name: string;
    disabled?: boolean;
    onAdd: (files: File[]) => void;
    onRemove: (image: CatalogImage) => void;
    onCover: (image: CatalogImage) => void;
    onReorder: (images: CatalogImage[]) => void;
}) {
    const urls = useSignedImageUrls(images);
    const ids = images.map(imageKey);
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    );
    return <section aria-labelledby="catalog-images-title" className="grid gap-2">
        <div className="flex items-baseline justify-between gap-2">
            <h3 id="catalog-images-title" className="font-semibold">장소 사진</h3>
            <span className="text-sm tabular-nums text-muted">{images.length} / {MAX_CATALOG_IMAGES}</span>
        </div>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => {
            if (disabled || !over || active.id === over.id) return;
            const from = ids.indexOf(String(active.id));
            const to = ids.indexOf(String(over.id));
            if (from >= 0 && to >= 0) onReorder(arrayMove([...images], from, to));
        }}>
        <SortableContext items={ids} strategy={rectSortingStrategy}>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {images.map((image, index) => {
                const source = 'path' in image ? urls?.[image.path] : image.preview;
                return <SortablePhoto key={imageKey(image)} id={imageKey(image)} index={index} sortable={!disabled && images.length > 1}>
                    {source ? <img src={source} alt={`${name} 사진 ${index + 1}`} className="size-full object-cover" draggable={false} />
                        : <span className="grid size-full place-items-center text-xs text-muted">{urls ? '표시 불가' : '불러오는 중'}</span>}
                    {index === 0
                        ? <span className="absolute left-1.5 top-1.5 rounded bg-ink/80 px-1.5 py-0.5 text-xs font-semibold text-white">대표</span>
                        : <button type="button" disabled={disabled} onClick={() => onCover(image)}
                            className="absolute right-1.5 bottom-1.5 left-10 min-h-7 rounded-md bg-paper/90 text-xs font-semibold text-ink shadow-sm hover:bg-paper">대표로</button>}
                    <button type="button" disabled={disabled} onClick={() => onRemove(image)} aria-label={`사진 ${index + 1} 삭제`} title="삭제"
                        className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-ink/70 text-white hover:bg-ink">
                        <X className="size-4" aria-hidden="true" />
                    </button>
                </SortablePhoto>;
            })}
            {images.length < MAX_CATALOG_IMAGES && <li>
                <label className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-line text-xs font-semibold text-muted focus-within:ring-2 focus-within:ring-primary ${disabled ? 'opacity-50' : 'cursor-pointer hover:border-primary hover:text-primary-ink'}`}>
                    <ImagePlus className="size-6" aria-hidden="true" />사진 추가
                    <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={disabled}
                        onChange={event => {
                            const files = Array.from(event.currentTarget.files ?? []);
                            event.currentTarget.value = '';
                            if (files.length) onAdd(files);
                        }} />
                </label>
            </li>}
        </ul>
        </SortableContext>
        </DndContext>
        <p className="text-xs text-muted">첫 번째 사진이 대표 사진입니다. 손잡이를 끌어 순서를 바꿀 수 있습니다.</p>
        <p className="text-xs text-muted">JPEG·PNG·WebP, 한 장당 최대 {MAX_CATALOG_IMAGE_BYTES / 1024 / 1024}MB · 업로드 시 자동 최적화</p>
    </section>;
}

function SortablePhoto({ id, index, sortable, children }: { id: string; index: number; sortable: boolean; children: ReactNode }) {
    const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id, disabled: !sortable });
    return <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}
        className={`relative aspect-square overflow-hidden rounded-lg border border-line bg-sunken ${isDragging ? 'z-10 shadow-pop' : ''}`}>
        {children}
        {sortable && <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners}
            className="absolute bottom-1 left-1 grid size-8 cursor-grab touch-none place-items-center rounded-lg bg-ink/80 text-white active:cursor-grabbing"
            aria-label={`${index + 1}번 사진 순서 옮기기`}>
            <GripVertical className="size-4" aria-hidden="true" />
        </button>}
    </li>;
}

/** 장소 상세용 사진 줄: 옆 사진이 살짝 보이는 가로 스크롤 (네이버·구글 지도 장소 패널 방식) */
export function CatalogImageStrip({ images, name }: { images: readonly CatalogImage[]; name: string }) {
    const urls = useSignedImageUrls(images);
    if (!images.length) return null;
    const single = images.length === 1;
    return <section aria-label="장소 사진" className="flex snap-x snap-mandatory gap-1.5 overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none]">
        {images.map((image, index) => {
            const source = 'path' in image ? urls?.[image.path] : image.preview;
            return <div key={imageKey(image)} className={`relative grid aspect-video shrink-0 snap-start place-items-center overflow-hidden rounded-xl bg-sunken ${single ? 'w-full' : 'w-[72%]'}`}>
                {source ? <img src={source} alt={`${name} 사진 ${index + 1}`} className="absolute inset-0 size-full object-cover" draggable={false} loading={index ? 'lazy' : 'eager'} />
                    : <span className="text-xs text-muted">{urls ? '사진을 표시할 수 없습니다.' : '사진 불러오는 중…'}</span>}
            </div>;
        })}
    </section>;
}
