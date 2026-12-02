import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  execFile: vi.fn(
    (
      _file: string,
      _args: string[],
      _options: unknown,
      callback: (
        error: Error | null,
        result: { stdout: string; stderr: string }
      ) => void
    ) => callback(null, { stdout: "", stderr: "" })
  ),
  open: vi.fn(async (_path: string) => {}),
}));

vi.mock("node:child_process", () => ({
  execFile: mocks.execFile,
}));

vi.mock("@vicinae/api", () => ({
  open: mocks.open,
  getApplications: vi.fn(async () => []),
}));

import { launchApp } from "../src/providers/apps";

const calculator = {
  id: "org.gnome.Calculator",
  name: "计算器",
  path: "/usr/share/applications/org.gnome.Calculator.desktop",
};

describe("launchApp", () => {
  beforeEach(() => {
    mocks.execFile.mockClear();
    mocks.open.mockClear();
  });

  it("launches through the Vicinae CLI without passing the .desktop path", async () => {
    await launchApp(calculator);

    expect(mocks.execFile).toHaveBeenCalledTimes(1);
    expect(mocks.execFile).toHaveBeenCalledWith(
      "vicinae",
      ["app", "launch", "org.gnome.Calculator"],
      { timeout: 5000 },
      expect.any(Function)
    );
    expect(mocks.open).not.toHaveBeenCalled();
  });

  it("passes --new when a new instance is requested", async () => {
    await launchApp(calculator, true);

    expect(mocks.execFile).toHaveBeenCalledWith(
      "vicinae",
      ["app", "launch", "--new", "org.gnome.Calculator"],
      { timeout: 5000 },
      expect.any(Function)
    );
  });

  it("falls back to open(path) when the app has no id", async () => {
    await launchApp({ ...calculator, id: "" });

    expect(mocks.open).toHaveBeenCalledWith(calculator.path);
    expect(mocks.execFile).not.toHaveBeenCalled();
  });
});
