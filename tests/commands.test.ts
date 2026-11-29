import { describe, expect, it } from "vitest";
import { parseCommandsJson } from "../src/providers/command-parser";

describe("vicinae command parser", () => {
  it("parses array payloads and filters out self extension commands", () => {
    const raw = JSON.stringify([
      {
        entrypoint: "clipboard-history.list",
        title: "剪贴板历史",
        extensionTitle: "Clipboard",
        description: "查看最近复制的内容",
        keywords: ["clipboard", "history"],
        mode: "view",
      },
      {
        entrypoint: "vicinae-pinyin.search",
        title: "Pinyin Search",
        mode: "view",
      },
      {
        entrypoint: "vicinae-pinyin/extra",
        title: "Extra",
        mode: "view",
      },
    ]);

    const parsed = parseCommandsJson(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toEqual({
      entrypoint: "clipboard-history.list",
      title: "剪贴板历史",
      subtitle: "Clipboard",
      description: "查看最近复制的内容",
      keywords: ["clipboard", "history"],
      mode: "view",
    });
  });

  it("supports wrapped { commands: [...] } payloads and deduplicates entrypoints", () => {
    const raw = JSON.stringify({
      commands: [
        {
          id: "system.sleep",
          name: "休眠电脑",
          subtitle: "System",
        },
        {
          id: "system.sleep",
          name: "Duplicate",
        },
      ],
    });

    const parsed = parseCommandsJson(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].entrypoint).toBe("system.sleep");
    expect(parsed[0].title).toBe("休眠电脑");
    expect(parsed[0].subtitle).toBe("System");
  });

  it("returns empty array for malformed or empty JSON", () => {
    expect(parseCommandsJson("")).toEqual([]);
    expect(parseCommandsJson("not-json{")).toEqual([]);
    expect(parseCommandsJson(JSON.stringify({ hello: "world" }))).toEqual([]);
  });
});
