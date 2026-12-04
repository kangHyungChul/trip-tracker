// 앱 진입점: CSS 를 불러오고, 저장소를 준비한 뒤 #root 요소에 React 앱을 그립니다.

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// 날짜 선택기 기본 CSS 를 먼저, 앱 CSS 를 나중에 불러와야 앱 쪽 보정 규칙이 우선 적용됩니다.
import './index.css';
import App from './App';
import { ConfirmProvider } from './hooks/useConfirm';
import { MapsProvider } from './hooks/useMaps';
import { ToastProvider } from './hooks/useToast';
import { CatalogRegionsProvider } from './hooks/useCatalogRegions';
import { requireMemberTripStorage } from './lib/storage';

requireMemberTripStorage();

createRoot(document.getElementById('root')!).render(
    // StrictMode: 개발 중 effect 를 두 번 실행하는 등 잠재적 문제를 미리 드러내 줍니다. (배포 빌드에는 영향 없음)
    <StrictMode>
        <ToastProvider>
            {/* 삭제·덮어쓰기 등에 쓰는 앱 자체 확인창 (useConfirm / useChoice) */}
            <ConfirmProvider>
                {/* Google 지도 스크립트 로드 + 상태 공유 (키가 없으면 지도 없이 동작) */}
                <MapsProvider>
                    <CatalogRegionsProvider><App /></CatalogRegionsProvider>
                </MapsProvider>
            </ConfirmProvider>
        </ToastProvider>
    </StrictMode>,
);
