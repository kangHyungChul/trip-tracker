import { useState } from 'react';
import { closeUrlPanel, useUrlText } from './useHashRoute';
import type { WorkspaceSection } from '../components/CatalogWorkspaceDialog';

type TaskPanel = { type: 'workspace'; section: WorkspaceSection; placeIds?: readonly string[] }
    | { type: 'merge'; pair: readonly [string, string] }
    | { type: 'correction'; placeIds?: readonly string[] };
type AdminPanel = { type: 'regions' | 'categories' | 'trash' | 'import' | 'research' | 'dashboard' | 'bulk' } | TaskPanel;

export function useCatalogAdminPanels() {
    const [panel, setPanel] = useState<AdminPanel>();
    const [task, setTask] = useState<TaskPanel>();
    const [reports, setReports] = useUrlText('inbox');
    const dashboardOpen = panel?.type === 'dashboard';
    const active: AdminPanel | undefined = reports === 'reports' ? { type: 'workspace', section: 'reports' } : dashboardOpen ? task : panel;

    function openPanel(next: AdminPanel) {
        if (next.type === 'workspace' && next.section === 'reports' && next.placeIds === undefined) {
            setReports('reports');
            return;
        }
        setTask(undefined);
        setPanel(next);
    }

    function openTask(next: TaskPanel) {
        if (next.type === 'workspace' && next.section === 'reports') openPanel(next);
        else if (dashboardOpen) setTask(next);
        else openPanel(next);
    }

    function closePanel() {
        setTask(undefined);
        setPanel(undefined);
    }

    function closeTask() {
        if (reports === 'reports') closeUrlPanel('inbox');
        else if (dashboardOpen) setTask(undefined);
        else closePanel();
    }

    const taskBackTo = dashboardOpen ? '작업 현황으로 돌아가기' : undefined;
    return { panel, task: active, dashboardOpen, taskBackTo, openPanel, openTask, closePanel, closeTask };
}
