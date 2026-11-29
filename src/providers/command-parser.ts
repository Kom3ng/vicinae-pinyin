import type { CommandItemData } from "../types";

interface RawCommandRecord {
  entrypoint?: unknown;
  id?: unknown;
  title?: unknown;
  name?: unknown;
  subtitle?: unknown;
  extension?: unknown;
  extensionTitle?: unknown;
  extensionName?: unknown;
  description?: unknown;
  keywords?: unknown;
  mode?: unknown;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/**
 * Parse JSON output from `vicinae cmd ls --json`, supporting either a top-level array
 * or an object wrapper (`{ commands: [...] }` / `{ items: [...] }`), and filter out
 * commands belonging to this extension to avoid recursive self-launching.
 */
export function parseCommandsJson(
  raw: string,
  selfExtensionPrefix = "vicinae-pinyin"
): CommandItemData[] {
  if (!raw || !raw.trim()) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  let list: unknown[];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.commands)) {
      list = obj.commands;
    } else if (Array.isArray(obj.items)) {
      list = obj.items;
    } else {
      return [];
    }
  } else {
    return [];
  }

  const results: CommandItemData[] = [];
  const seen = new Set<string>();

  for (const entry of list) {
    if (!entry || typeof entry !== "object") {
      continue;
    }
    const rec = entry as RawCommandRecord;
    const entrypoint = asString(rec.entrypoint) || asString(rec.id);
    if (!entrypoint || seen.has(entrypoint)) {
      continue;
    }

    if (
      selfExtensionPrefix &&
      (entrypoint === selfExtensionPrefix ||
        entrypoint.startsWith(`${selfExtensionPrefix}.`) ||
        entrypoint.startsWith(`${selfExtensionPrefix}/`))
    ) {
      continue;
    }

    const title = asString(rec.title) || asString(rec.name) || entrypoint;
    const inferredExt = entrypoint.includes(".")
      ? entrypoint.split(".")[0]
      : "";
    const subtitle =
      asString(rec.extensionTitle) ||
      asString(rec.extensionName) ||
      asString(rec.extension) ||
      asString(rec.subtitle) ||
      inferredExt;

    const description = asString(rec.description) || undefined;
    const keywords = asStringArray(rec.keywords);
    const mode = asString(rec.mode) || undefined;

    seen.add(entrypoint);
    results.push({
      entrypoint,
      title,
      subtitle,
      description,
      keywords,
      mode,
    });
  }

  return results;
}
