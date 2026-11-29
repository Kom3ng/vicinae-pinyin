import os from "node:os";
import path from "node:path";
import type {
  ExtensionPreferences,
  ParsedPreferences,
  SearchScope,
} from "../types";

const VALID_SCOPES: ReadonlySet<SearchScope> = new Set([
  "all",
  "app",
  "window",
  "file",
  "command",
]);

const DEFAULT_SEARCH_PATHS = "~/Desktop, ~/Documents, ~/Downloads";

export function expandHomePath(
  inputPath: string,
  homeDir: string = os.homedir()
): string {
  const trimmed = inputPath.trim();
  if (!trimmed) {
    return "";
  }
  if (trimmed === "~") {
    return homeDir;
  }
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
    return path.join(homeDir, trimmed.slice(2));
  }
  return path.resolve(trimmed);
}

export function parseSearchPaths(
  raw?: string,
  homeDir: string = os.homedir()
): string[] {
  const source = raw && raw.trim().length > 0 ? raw : DEFAULT_SEARCH_PATHS;
  const parts = source
    .split(/[\n,]/)
    .map((entry) => expandHomePath(entry, homeDir))
    .filter((entry) => entry.length > 0);

  return Array.from(new Set(parts));
}

export function clampInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (!raw) {
    return fallback;
  }
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, parsed));
}

export function parseScope(raw?: string): SearchScope {
  if (raw && VALID_SCOPES.has(raw as SearchScope)) {
    return raw as SearchScope;
  }
  return "all";
}

export function normalizePreferences(
  raw: Partial<ExtensionPreferences>,
  homeDir: string = os.homedir()
): ParsedPreferences {
  return {
    defaultScope: parseScope(raw.defaultScope),
    searchPaths: parseSearchPaths(raw.searchPaths, homeDir),
    maxFileDepth: clampInt(raw.maxFileDepth, 4, 1, 8),
    maxFiles: clampInt(raw.maxFiles, 3000, 100, 20000),
    includeHiddenFiles: raw.includeHiddenFiles ?? false,
    enableApps: raw.enableApps ?? true,
    enableWindows: raw.enableWindows ?? true,
    enableFiles: raw.enableFiles ?? true,
    enableCommands: raw.enableCommands ?? true,
  };
}
