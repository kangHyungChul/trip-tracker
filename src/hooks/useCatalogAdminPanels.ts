import { useState } from 'react';
import type { WorkspaceSection } from '../components/CatalogWorkspaceDialog';

type TaskPanel = { type: 'workspace'; section: WorkspaceSection; placeIds?: readonly string[] }
    | { type: 'merge'; pair: readonly [string, string] }
    | { type: 'correction'; placeIds?: readonly string[] };
type AdminPanel = { type: 'tools' | 'regions' | 'trash' | 'import' | 'dashboard' | 'bulk' } | TaskPanel;

export function useCatalogAdminPanels() {
    const [panel, setPanel] = useState<AdminPanel>();
    const [task, setTask] = useState<TaskPanel>();
    const [fromTools, setFromTools] = useState(false);
    const dashboardOpen = panel?.type === 'dashboard';
    const active = dashboardOpen ? task : panel;

    function openPanel(next: AdminPanel, origin?: 'tools') {
        setTask(undefined);
        setPanel(next);
        setFromTools(origin === 'tools');
    }

    function openTask(next: TaskPanel) {
        if (dashboardOpen) setTask(next);
        else openPanel(next);
    }

    function closePanel() {
        setTask(undefined);
        setPanel(fromTools ? { type: 'tools' } : undefined);
        setFromTools(false);
    }

    function closeTask() {
        if (dashboardOpen) setTask(undefined);
        else closePanel();
    }

    const panelBackTo = fromTools ? '장소 관리 도구로 돌아가기' : undefined;
    const taskBackTo = dashboardOpen ? '작업 현황으로 돌아가기' : panelBackTo;
    return { panel, task: active, dashboardOpen, panelBackTo, taskBackTo, openPanel, openTask, closePanel, closeTask };
}
