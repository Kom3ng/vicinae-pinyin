import { Icon, WindowManagement } from "@vicinae/api";
import type { ProviderResult, SearchField, WindowSearchItem } from "../types";

function toWindowSearchItem(
  win: WindowManagement.Window,
  workspaceNames: Map<string, string>
): WindowSearchItem {
  const appName = win.application?.name ?? "";
  const displayTitle = win.title || appName || "未命名窗口";
  const workspaceName = win.workspaceId
    ? workspaceNames.get(win.workspaceId)
    : undefined;

  const searchFields: SearchField[] = [];
  if (win.title) {
    searchFields.push({ text: win.title, weight: 1.0 });
  }
  if (appName) {
    searchFields.push({ text: appName, weight: 0.85 });
  }
  if (workspaceName) {
    searchFields.push({ text: workspaceName, weight: 0.3 });
  }
  if (searchFields.length === 0) {
    searchFields.push({ text: displayTitle, weight: 1.0 });
  }

  let accessoryText = "窗口";
  if (win.active) {
    accessoryText = workspaceName ? `当前 · ${workspaceName}` : "当前活动";
  } else if (workspaceName) {
    accessoryText = `工作区 ${workspaceName}`;
  }

  const icon =
    win.application?.icon ||
    (win.application?.path
      ? { fileIcon: win.application.path }
      : Icon.AppWindow);

  return {
    id: `window:${win.id}`,
    kind: "window",
    title: displayTitle,
    subtitle: appName && appName !== displayTitle ? appName : "",
    accessoryText,
    active: win.active,
    icon,
    searchFields,
    window: win,
  };
}

export async function loadWindowItems(): Promise<ProviderResult> {
  try {
    const windows = await WindowManagement.getWindows();
    const workspaceNames = new Map<string, string>();
    try {
      const workspaces = await WindowManagement.getWorkspaces();
      for (const ws of workspaces) {
        if (ws.id && ws.name) {
          workspaceNames.set(ws.id, ws.name);
        }
      }
    } catch {
      // Workspaces may not be supported on all window managers.
    }

    const items = windows.map((win) => toWindowSearchItem(win, workspaceNames));
    return { items };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { items: [], error: `获取窗口列表失败: ${message}` };
  }
}

export async function focusWindowItem(
  win: WindowManagement.Window
): Promise<boolean> {
  if (typeof win.focus === "function") {
    return win.focus();
  }
  return WindowManagement.focusWindow(win);
}
