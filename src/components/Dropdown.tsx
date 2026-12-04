import { useRef, type ReactNode } from 'react';

export function Dropdown({ label, className, triggerClassName, panelClassName, trigger, children }: {
    label: string;
    className: string;
    triggerClassName: string;
    panelClassName: string;
    trigger: ReactNode;
    children: (close: () => void) => ReactNode;
}) {
    const details = useRef<HTMLDetailsElement>(null);
    const summary = useRef<HTMLElement>(null);
    function close(restoreFocus = false) {
        if (details.current) details.current.open = false;
        if (restoreFocus) summary.current?.focus();
    }

    return <details ref={details} className={className} onKeyDown={event => {
        if (event.key === 'Escape' && details.current?.open) {
            event.preventDefault();
            event.stopPropagation();
            close(true);
        }
    }}>
        <summary ref={summary} aria-label={label} className={triggerClassName + ' relative z-[1] cursor-pointer list-none [&::-webkit-details-marker]:hidden'}>{trigger}</summary>
        <div aria-hidden="true" className="fixed inset-0 z-0 touch-none" onClick={event => { event.stopPropagation(); close(true); }} />
        <div className={'absolute right-0 top-full z-[2] ' + panelClassName}>{children(() => close())}</div>
    </details>;
}
