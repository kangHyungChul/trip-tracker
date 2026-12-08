import { useState } from 'react';
import type { WorkspaceSection } from '../components/CatalogWorkspaceDialog';

type TaskPanel = { type: 'workspace'; section: WorkspaceSection; placeIds?: readonly string[] }
    | { type: 'merge'; pair: readonly [string, string] }
    | { type: 'correction'; placeIds?: readonly string[] };
type AdminPanel = { type: 'tools' | 'regions' | 'trash' | 'import' | 'dashboard' | 'bulk' } | TaskPanel;

export function useCatalogAdminPanels() {
    const [panel, setPanel] = useState<AdminPanel>();
    const [task, setTask] = useState<TaskPanel>();
    const dashboardOpen = panel?.type === 'dashboard';
    const active = dashboardOpen ? task : panel;

    function openPanel(next: AdminPanel) {
        setTask(undefined);
        setPanel(next);
    }

    function openTask(next: TaskPanel) {
        if (dashboardOpen) setTask(next);
        else openPanel(next);
    }

    function closePanel() {
        setTask(undefined);
        setPanel(undefined);
    }

    function closeTask() {
        if (dashboardOpen) setTask(undefined);
        else closePanel();
    }

    return { panel, task: active, dashboardOpen, openPanel, openTask, closePanel, closeTask };
}
