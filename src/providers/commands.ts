import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Icon } from "@vicinae/api";
import type {
  CommandItemData,
  CommandSearchItem,
  ProviderResult,
  SearchField,
} from "../types";
import { parseCommandsJson } from "./command-parser";

const execFileAsync = promisify(execFile);

function toCommandSearchItem(cmd: CommandItemData): CommandSearchItem {
  const searchFields: SearchField[] = [{ text: cmd.title, weight: 1.0 }];
  if (cmd.subtitle && cmd.subtitle !== cmd.title) {
    searchFields.push({ text: cmd.subtitle, weight: 0.6 });
  }
  if (cmd.description) {
    searchFields.push({ text: cmd.description, weight: 0.45 });
  }
  for (const kw of cmd.keywords) {
    searchFields.push({ text: kw, weight: 0.7 });
  }
  searchFields.push({ text: cmd.entrypoint, weight: 0.35 });

  return {
    id: `command:${cmd.entrypoint}`,
    kind: "command",
    title: cmd.title,
    subtitle: cmd.subtitle || cmd.description || cmd.entrypoint,
    accessoryText: "命令",
    icon: Icon.Terminal,
    searchFields,
    command: cmd,
  };
}

export async function loadCommandItems(): Promise<ProviderResult> {
  try {
    const { stdout } = await execFileAsync("vicinae", ["cmd", "ls", "--json"], {
      timeout: 3000,
    });
    const commands = parseCommandsJson(stdout);
    return { items: commands.map(toCommandSearchItem) };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { items: [], error: `获取 Vicinae 命令失败: ${message}` };
  }
}

export async function launchVicinaeCommand(entrypoint: string): Promise<void> {
  await execFileAsync("vicinae", ["cmd", "launch", entrypoint], {
    timeout: 5000,
  });
}
