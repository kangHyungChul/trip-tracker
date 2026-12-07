import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { signCatalogImages, type CatalogImage } from '../lib/catalogImages';

export function CatalogImageGallery({ images, name }: { images: readonly CatalogImage[]; name: string }) {
    if (!images.length) return null;
    const paths = images.flatMap(image => 'path' in image ? [image.path] : []);
    return <Gallery key={JSON.stringify(images.map(image => 'path' in image ? image.path : image.preview))}
        images={images} name={name} signatureKey={JSON.stringify(paths)} />;
}

function Gallery({ images, name, signatureKey }: { images: readonly CatalogImage[]; name: string; signatureKey: string }) {
    const track = useRef<HTMLDivElement>(null);
    const [index, setIndex] = useState(0);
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
                return <div key={'path' in image ? image.path : image.preview} className="grid aspect-video w-full shrink-0 snap-start place-items-center">
                    {source ? <img src={source} alt={name + ' 사진 ' + (position + 1)} className="aspect-video w-full object-cover"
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
