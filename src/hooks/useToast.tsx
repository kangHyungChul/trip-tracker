// 화면 하단 알림(토스트) 공유 컨텍스트.
// 어느 컴포넌트에서든 useToast() 로 받은 함수를 호출하면 메시지가 5.2초 동안 표시됩니다.

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

type ToastAction = { label: string; run: () => void };
type ShowToast = (message: string, action?: ToastAction) => void;

// 기본값은 아무것도 하지 않는 함수 (Provider 밖에서 호출돼도 오류가 나지 않도록)
const ToastContext = createContext<ShowToast>(() => {});

/** 토스트 표시 함수를 반환합니다. */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
    const [message, setMessage] = useState<{ text: string; action?: ToastAction } | null>(null);
    // 이전 타이머를 취소하기 위해 ref 에 보관합니다. (렌더링과 무관한 값)
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    // useCallback: 함수 참조를 고정해 이 함수를 의존성으로 쓰는 effect 가 불필요하게 다시 실행되지 않게 합니다.
    const show = useCallback<ShowToast>((text, action) => {
        setMessage({ text, action });
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setMessage(null), action ? 9000 : 5200);
    }, []);

    // 컴포넌트가 사라질 때 남은 타이머 정리
    useEffect(() => () => clearTimeout(timer.current), []);

    return (
        <ToastContext.Provider value={show}>
            {children}
            {message !== null && (
                // role="status": 화면 낭독기가 메시지를 읽어 주도록 합니다.
                <div
                    className="fixed bottom-[25px] left-1/2 z-[10000] flex max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-lg bg-ink px-5 py-3 text-xs text-white shadow-pop"
                >
                    <span role="status">{message.text}</span>
                    {message.action && <button type="button" className="min-h-8 shrink-0 font-semibold underline" onClick={() => {
                        clearTimeout(timer.current);
                        setMessage(null);
                        message.action?.run();
                    }}>{message.action.label}</button>}
                </div>
            )}
        </ToastContext.Provider>
    );
}
