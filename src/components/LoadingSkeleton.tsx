type SkeletonShape = 'rows' | 'cards' | 'form' | 'map';

export function LoadingSkeleton({ label, shape = 'rows', count = 3, className = '' }: {
    label: string;
    shape?: SkeletonShape;
    count?: number;
    className?: string;
}) {
    return (
        <div role="status" className={className}>
            <span className="sr-only">{label}</span>
            <div aria-hidden="true" className={`motion-safe:animate-pulse ${shape === 'cards' ? 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3' : shape === 'map' ? 'h-full' : 'grid gap-3'}`}>
                {shape === 'map' ? (
                    <div className="h-full min-h-28 rounded-xl bg-line/60" />
                ) : Array.from({ length: count }, (_, index) => (
                    <div key={index} className={`flex gap-3 rounded-xl ${shape === 'cards' ? 'min-h-36 border border-line bg-paper p-5' : 'px-3 py-2'}`}>
                        {shape === 'rows' && <span className="size-10 shrink-0 rounded-lg bg-line/70" />}
                        <div className="grid flex-1 content-center gap-2">
                            <span className={`block rounded-md bg-line/70 ${shape === 'form' ? 'h-10 w-full' : 'h-4 w-3/4'}`} />
                            {shape !== 'form' && <span className="block h-3 w-2/5 rounded-md bg-line/55" />}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

