import { Cache, Icon } from "@vicinae/api";
import type {
  FileItemData,
  FileSearchItem,
  ParsedPreferences,
  ProviderResult,
  SearchField,
} from "../types";
import { scanDirectories } from "./file-scanner";

const FILE_CACHE_TTL_MS = 60_000;

let fileCache: Cache | null = null;

function getFileCache(): Cache {
  if (!fileCache) {
    fileCache = new Cache({
      namespace: "vicinae-pinyin-files",
      ttl: FILE_CACHE_TTL_MS,
    });
  }
  return fileCache;
}

function toFileSearchItem(file: FileItemData): FileSearchItem {
  const searchFields: SearchField[] = [
    { text: file.name, weight: 1.0 },
    { text: file.relativePath, weight: 0.55 },
  ];
  if (file.parentDisplay && file.parentDisplay !== file.relativePath) {
    searchFields.push({ text: file.parentDisplay, weight: 0.35 });
  }

  return {
    id: `file:${file.fullPath}`,
    kind: "file",
    title: file.name,
    subtitle: file.parentDisplay,
    accessoryText: file.isDirectory ? "目录" : "文件",
    icon: file.isDirectory ? Icon.Folder : { fileIcon: file.fullPath },
    searchFields,
    file,
  };
}

function buildCacheKey(prefs: ParsedPreferences): string {
  return JSON.stringify({
    roots: prefs.searchPaths,
    depth: prefs.maxFileDepth,
    max: prefs.maxFiles,
    hidden: prefs.includeHiddenFiles,
  });
}

export async function loadFileItems(
  prefs: ParsedPreferences,
  forceRefresh = false
): Promise<ProviderResult> {
  try {
    const cacheKey = buildCacheKey(prefs);
    const cache = getFileCache();

    if (!forceRefresh) {
      const cachedRaw = cache.get(cacheKey);
      if (cachedRaw) {
        const cachedFiles = JSON.parse(cachedRaw) as FileItemData[];
        return { items: cachedFiles.map(toFileSearchItem) };
      }
    }

    const scanned = await scanDirectories({
      roots: prefs.searchPaths,
      maxDepth: prefs.maxFileDepth,
      maxFiles: prefs.maxFiles,
      includeHidden: prefs.includeHiddenFiles,
    });

    cache.set(cacheKey, JSON.stringify(scanned), { ttl: FILE_CACHE_TTL_MS });
    return { items: scanned.map(toFileSearchItem) };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { items: [], error: `扫描本地文件失败: ${message}` };
  }
}
