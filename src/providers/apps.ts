import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { type Application, getApplications, open } from "@vicinae/api";
import type { AppSearchItem, ProviderResult, SearchField } from "../types";

const execFileAsync = promisify(execFile);

function toAppSearchItem(app: Application): AppSearchItem {
  const searchFields: SearchField[] = [{ text: app.name, weight: 1.0 }];
  if (app.id && app.id !== app.name) {
    searchFields.push({ text: app.id, weight: 0.45 });
  }
  if (app.path) {
    searchFields.push({ text: app.path, weight: 0.25 });
  }

  return {
    id: `app:${app.id || app.path}`,
    kind: "app",
    title: app.name,
    subtitle: app.id && app.id !== app.name ? app.id : app.path,
    accessoryText: "应用",
    icon: app.icon ? app.icon : { fileIcon: app.path },
    searchFields,
    app,
  };
}

export async function loadAppItems(): Promise<ProviderResult> {
  try {
    const apps = await getApplications();
    const seen = new Set<string>();
    const items: AppSearchItem[] = [];

    for (const app of apps) {
      const key = app.id || app.path || app.name;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      items.push(toAppSearchItem(app));
    }

    return { items };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { items: [], error: `加载应用失败: ${message}` };
  }
}

export async function launchApp(
  app: Application,
  newInstance = false
): Promise<void> {
  if (!app.id) {
    await open(app.path);
    return;
  }

  // `open(target, app)` means "open target with app", which makes Vicinae pass
  // the .desktop file as an argument to the app binary. Launch via the CLI instead.
  const args = newInstance
    ? ["app", "launch", "--new", app.id]
    : ["app", "launch", app.id];
  await execFileAsync("vicinae", args, { timeout: 5000 });
}
