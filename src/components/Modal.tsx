// 네이티브 <dialog> 요소를 React 상태(open)로 제어하는 공통 모달.
// showModal() 을 써야 배경 클릭 차단·포커스 가두기·Esc 닫기가 브라우저 기본 동작으로 처리됩니다.

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
    open: boolean;
    /** Esc 키·닫기 버튼 등으로 닫힐 때 호출됩니다. 부모는 여기서 open 을 false 로 바꿔야 합니다. */
    onClose: () => void;
    onCancel?: () => void;
    children: ReactNode;
    /** 모달 제목 요소의 id (화면 낭독기용) */
    labelledBy?: string;
    /** 지도와 목록을 함께 보여줄 때는 wide를 사용합니다. */
    size?: 'default' | 'small' | 'wide';
}

const modalWidths = { default: 'max-w-[680px]', small: 'max-w-[420px]', wide: 'max-w-[1000px]' };

export function Modal({ open, onClose, onCancel, children, labelledBy, size = 'default' }: ModalProps) {
    const ref = useRef<HTMLDialogElement>(null);
    const opener = useRef<HTMLElement | null>(null);

    useLayoutEffect(() => {
        const dialog = ref.current;
        return () => {
            if (!dialog?.open) return;
            const target = opener.current;
            dialog.close();
            // Conditional dialogs can leave focus on the body after removal.
            requestAnimationFrame(() => {
                if (document.activeElement === document.body && !document.querySelector('dialog[open]') && target?.isConnected) {
                    target.focus({ preventScroll: true });
                }
            });
        };
    }, []);

    // open 값과 실제 dialog 열림 상태를 맞춥니다.
    useEffect(() => {
        const dialog = ref.current;
        if (!dialog) return;
        if (open && !dialog.open) {
            opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            dialog.showModal();
        } else if (!open && dialog.open) dialog.close();
    }, [open]);

    return (
        <dialog
            ref={ref}
            // Esc 키로 닫으면 브라우저가 close 이벤트를 보냅니다. 부모 상태도 닫힘으로 맞춥니다.
            onClose={event => { if (open && !event.currentTarget.open) onClose(); }}
            onCancel={onCancel ? event => { event.preventDefault(); onCancel(); } : undefined}
            aria-labelledby={labelledBy}
            className={`max-h-[calc(100dvh-2rem)] w-[calc(100%-28px)] overscroll-contain ${modalWidths[size]} rounded-[20px] border border-line bg-paper p-0 text-ink shadow-[0_24px_80px_#182c3830] backdrop:bg-[#182c3866] backdrop:backdrop-blur-[3px]`}
        >
            {/* 닫혀 있을 때는 내용을 렌더링하지 않아, 다시 열 때마다 폼 상태가 새로 초기화됩니다. */}
            {open && children}
        </dialog>
    );
}

/** 모달 상단 제목 영역 (작은 머리말 + 제목 + X 닫기 버튼) */
export function ModalHead({ id, subtitle, title, onClose }: { id?: string; subtitle?: ReactNode; title: string; onClose: () => void }) {
    return (
        <div className="flex items-center justify-between gap-2.5 border-b border-line px-[25px] py-[23px] max-phone:p-[18px]">
            <div className="min-w-0">
                <h2 id={id} className="m-0 wrap-anywhere text-[21px] leading-[1.4] font-semibold tracking-[-0.6px] max-phone:text-[20px]">
                    {title}
                </h2>
                {subtitle && <p className="mt-1 text-[12px] text-muted">{subtitle}</p>}
            </div>
            {/* 누르기 쉽게 36px 정사각형 영역 가운데에 22px X 아이콘 */}
            <button type="button" onClick={onClose} aria-label="닫기" className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-ink">
                <X className="size-[22px]" />
            </button>
        </div>
    );
}

/** 모달 하단 버튼 영역. 내용이 길어 스크롤돼도 아래에 붙어 있습니다. */
export function ModalFooter({ children }: { children: ReactNode }) {
    return (
        <div className="sticky bottom-0 flex flex-wrap justify-end gap-2.5 border-t border-line bg-paper px-[25px] py-[17px] max-phone:px-4">{children}</div>
    );
}
