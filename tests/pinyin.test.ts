import { describe, expect, it } from "vitest";
import {
  matchPinyin,
  matchSingleToken,
  scoreSearchItem,
} from "../src/lib/pinyin";

describe("pinyin matching engine", () => {
  it("matches full pinyin queries", () => {
    expect(matchPinyin("微信", "weixin")).not.toBeNull();
    expect(matchPinyin("网易云音乐", "wangyiyun")).not.toBeNull();
    expect(matchPinyin("中文拼音", "zhongwenpinyin")).not.toBeNull();
  });

  it("matches pinyin initials", () => {
    expect(matchPinyin("微信", "wx")).not.toBeNull();
    expect(matchPinyin("网易云音乐", "wyy")).not.toBeNull();
    expect(matchPinyin("中文拼音", "zwpy")).not.toBeNull();
  });

  it("matches partial syllables and mixed initial+full pinyin", () => {
    expect(matchPinyin("微信", "weix")).not.toBeNull();
    expect(matchPinyin("网易云音乐", "wangyy")).not.toBeNull();
    expect(matchPinyin("汉语拼音", "hyp")).not.toBeNull();
  });

  it("matches polyphonic characters using any valid reading", () => {
    expect(matchPinyin("会计", "kuaiji")).not.toBeNull();
    expect(matchPinyin("会计", "huiji")).not.toBeNull();
    expect(matchPinyin("会计", "kj")).not.toBeNull();

    expect(matchPinyin("音乐", "yinyue")).not.toBeNull();
    expect(matchPinyin("音乐", "yinle")).not.toBeNull();

    expect(matchPinyin("重庆", "chongqing")).not.toBeNull();
    expect(matchPinyin("重庆", "zhongqing")).not.toBeNull();
  });

  it("matches mixed Chinese, Latin letters, and digits", () => {
    expect(matchPinyin("微信文档2026.pdf", "wxwd")).not.toBeNull();
    expect(matchPinyin("微信文档2026.pdf", "2026")).not.toBeNull();
    expect(matchPinyin("VSCode插件", "vscj")).not.toBeNull();
    expect(matchPinyin("VSCode插件", "vscodecj")).not.toBeNull();
    expect(matchPinyin("VSCode插件", "vscode")).not.toBeNull();
  });

  it("supports multi-token queries across multiple fields", () => {
    const fields = [
      { text: "报销单.xlsx", weight: 1.0 },
      { text: "~/Documents/2026/财务", weight: 0.6 },
    ];

    expect(scoreSearchItem(fields, "bxd cw")).not.toBeNull();
    expect(scoreSearchItem(fields, "baoxiao 2026")).not.toBeNull();
    expect(scoreSearchItem(fields, "bxd nonexistent")).toBeNull();
  });

  it("ranks exact > prefix > substring > continuous pinyin > fuzzy pinyin", () => {
    const exact = matchSingleToken("weixin", "weixin");
    const prefix = matchSingleToken("weixin-desktop", "weixin");
    const substring = matchSingleToken("my-weixin", "weixin");
    const continuousPinyin = matchSingleToken("微信", "weixin");
    const fuzzyPinyin = matchSingleToken("微端信息", "wx");

    expect(exact).not.toBeNull();
    expect(prefix).not.toBeNull();
    expect(substring).not.toBeNull();
    expect(continuousPinyin).not.toBeNull();
    expect(fuzzyPinyin).not.toBeNull();

    expect(exact!.score).toBeGreaterThan(prefix!.score);
    expect(prefix!.score).toBeGreaterThan(substring!.score);
    expect(substring!.score).toBeGreaterThan(continuousPinyin!.score);
    expect(continuousPinyin!.score).toBeGreaterThan(fuzzyPinyin!.score);
  });

  it("returns null for empty queries or non-matching text", () => {
    expect(matchPinyin("微信", "")).toBeNull();
    expect(matchPinyin("", "wx")).toBeNull();
    expect(matchPinyin("微信", "zhifubao")).toBeNull();
    expect(scoreSearchItem([{ text: "微信", weight: 1 }], "   ")).toBeNull();
  });
});
