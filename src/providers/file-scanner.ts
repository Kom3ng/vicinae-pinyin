import type { Dirent } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { FileItemData } from "../types";

export interface ScanOptions {
  roots: string[];
  maxDepth: number;
  maxFiles: number;
  includeHidden: boolean;
  homeDir?: string;
}

const IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  "target",
  "dist",
  ".cache",
  "__pycache__",
  ".venv",
  "venv",
  ".next",
  ".nuxt",
]);

export function shortenHomePath(
  targetPath: string,
  homeDir: string = os.homedir()
): string {
  if (targetPath === homeDir) {
    return "~";
  }
  if (targetPath.startsWith(homeDir + path.sep)) {
    return `~${targetPath.slice(homeDir.length)}`;
  }
  return targetPath;
}

/**
 * Breadth-first filesystem scanner with depth, count, hidden-file, and ignore-dir guards.
 * Pure Node.js implementation with no external binary or Vicinae runtime dependencies.
 */
export async function scanDirectories(
  options: ScanOptions
): Promise<FileItemData[]> {
  const {
    roots,
    maxDepth,
    maxFiles,
    includeHidden,
    homeDir = os.homedir(),
  } = options;

  const results: FileItemData[] = [];
  const seenPaths = new Set<string>();
  const queue: Array<{ dirPath: string; depth: number; rootPath: string }> = [];

  for (const root of roots) {
    const resolved = path.resolve(root);
    try {
      const stat = await fs.stat(resolved);
      if (stat.isDirectory()) {
        queue.push({ dirPath: resolved, depth: 0, rootPath: resolved });
      }
    } catch {
      // Skip non-existent or inaccessible root directories.
    }
  }

  let head = 0;
  while (head < queue.length && results.length < maxFiles) {
    const current = queue[head++];
    if (current.depth >= maxDepth) {
      continue;
    }

    let entries: Dirent[];
    try {
      entries = await fs.readdir(current.dirPath, { withFileTypes: true });
    } catch {
      // Skip directories with permission or I/O errors.
      continue;
    }

    for (const entry of entries) {
      if (results.length >= maxFiles) {
        break;
      }

      const name = entry.name;
      if (!includeHidden && name.startsWith(".")) {
        continue;
      }
      if (entry.isSymbolicLink()) {
        continue;
      }

      const fullPath = path.join(current.dirPath, name);
      if (seenPaths.has(fullPath)) {
        continue;
      }

      const isDirectory = entry.isDirectory();
      if (isDirectory && IGNORED_DIRS.has(name)) {
        continue;
      }

      seenPaths.add(fullPath);
      const relativePath = path.relative(current.rootPath, fullPath) || name;
      const parentDisplay = shortenHomePath(path.dirname(fullPath), homeDir);

      results.push({
        fullPath,
        name,
        parentDisplay,
        relativePath,
        isDirectory,
      });

      if (isDirectory && current.depth + 1 < maxDepth) {
        queue.push({
          dirPath: fullPath,
          depth: current.depth + 1,
          rootPath: current.rootPath,
        });
      }
    }
  }

  return results;
}
