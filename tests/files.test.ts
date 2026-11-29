import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { scoreSearchItem } from "../src/lib/pinyin";
import { normalizePreferences } from "../src/lib/preferences-parser";
import { scanDirectories } from "../src/providers/file-scanner";

describe("local file scanner", () => {
  let tempRoot: string;

  beforeEach(async () => {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "vicinae-pinyin-test-"));
    await fs.mkdir(path.join(tempRoot, "工作文档", "子目录", "深层目录"), {
      recursive: true,
    });
    await fs.mkdir(path.join(tempRoot, "node_modules", "pkg"), {
      recursive: true,
    });
    await fs.mkdir(path.join(tempRoot, ".git", "objects"), {
      recursive: true,
    });
    await fs.mkdir(path.join(tempRoot, ".hidden-dir"), {
      recursive: true,
    });

    await fs.writeFile(
      path.join(tempRoot, "工作文档", "报销单2026.xlsx"),
      "data"
    );
    await fs.writeFile(
      path.join(tempRoot, "工作文档", "子目录", "项目计划.md"),
      "plan"
    );
    await fs.writeFile(
      path.join(tempRoot, "工作文档", "子目录", "深层目录", "太深了.txt"),
      "deep"
    );
    await fs.writeFile(path.join(tempRoot, ".hidden-file.txt"), "secret");
    await fs.writeFile(
      path.join(tempRoot, ".hidden-dir", "inside.txt"),
      "secret"
    );
    await fs.writeFile(
      path.join(tempRoot, "node_modules", "pkg", "index.js"),
      "mod"
    );
    await fs.writeFile(path.join(tempRoot, ".git", "HEAD"), "ref");
  });

  afterEach(async () => {
    await fs.rm(tempRoot, { recursive: true, force: true });
  });

  it("scans Chinese and English files while skipping ignored dirs and hidden files", async () => {
    const items = await scanDirectories({
      roots: [tempRoot, path.join(tempRoot, "non-existent")],
      maxDepth: 3,
      maxFiles: 100,
      includeHidden: false,
      homeDir: tempRoot,
    });

    const names = items.map((item) => item.name);
    expect(names).toContain("工作文档");
    expect(names).toContain("报销单2026.xlsx");
    expect(names).toContain("项目计划.md");
    expect(names).not.toContain("太深了.txt");
    expect(names).not.toContain(".hidden-file.txt");
    expect(names).not.toContain(".hidden-dir");
    expect(names).not.toContain("node_modules");
    expect(names).not.toContain(".git");

    const xmjh = items.find((item) => item.name === "项目计划.md")!;
    expect(
      scoreSearchItem(
        [
          { text: xmjh.name, weight: 1 },
          { text: xmjh.relativePath, weight: 0.5 },
        ],
        "xmjh gzwd"
      )
    ).not.toBeNull();
  });

  it("includes hidden files when includeHidden is true and respects maxFiles", async () => {
    const hiddenItems = await scanDirectories({
      roots: [tempRoot],
      maxDepth: 2,
      maxFiles: 100,
      includeHidden: true,
      homeDir: tempRoot,
    });
    expect(hiddenItems.map((i) => i.name)).toContain(".hidden-file.txt");
    expect(hiddenItems.map((i) => i.name)).not.toContain("node_modules");
    expect(hiddenItems.map((i) => i.name)).not.toContain(".git");

    const capped = await scanDirectories({
      roots: [tempRoot],
      maxDepth: 4,
      maxFiles: 2,
      includeHidden: true,
      homeDir: tempRoot,
    });
    expect(capped).toHaveLength(2);
  });

  it("normalizes and clamps preferences safely", () => {
    const prefs = normalizePreferences(
      {
        defaultScope: "invalid-scope",
        searchPaths: "~/Desktop, /tmp\n~/Documents, ~/Desktop",
        maxFileDepth: "99",
        maxFiles: "10",
      },
      "/home/tester"
    );

    expect(prefs.defaultScope).toBe("all");
    expect(prefs.searchPaths).toEqual([
      "/home/tester/Desktop",
      "/tmp",
      "/home/tester/Documents",
    ]);
    expect(prefs.maxFileDepth).toBe(8);
    expect(prefs.maxFiles).toBe(100);
    expect(prefs.enableApps).toBe(true);
  });
});
