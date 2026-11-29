import type { Application, ImageLike, WindowManagement } from "@vicinae/api";

export type SearchScope = "all" | "app" | "window" | "file" | "command";

export type ItemKind = Exclude<SearchScope, "all">;

export interface SearchField {
  text: string;
  weight: number;
}

export interface FileItemData {
  fullPath: string;
  name: string;
  parentDisplay: string;
  relativePath: string;
  isDirectory: boolean;
}

export interface CommandItemData {
  entrypoint: string;
  title: string;
  subtitle: string;
  description?: string;
  keywords: string[];
  mode?: string;
}

interface BaseSearchItem {
  id: string;
  kind: ItemKind;
  title: string;
  subtitle: string;
  accessoryText?: string;
  icon?: ImageLike;
  active?: boolean;
  searchFields: SearchField[];
}

export interface AppSearchItem extends BaseSearchItem {
  kind: "app";
  app: Application;
}

export interface WindowSearchItem extends BaseSearchItem {
  kind: "window";
  window: WindowManagement.Window;
}

export interface FileSearchItem extends BaseSearchItem {
  kind: "file";
  file: FileItemData;
}

export interface CommandSearchItem extends BaseSearchItem {
  kind: "command";
  command: CommandItemData;
}

export type SearchItem =
  | AppSearchItem
  | WindowSearchItem
  | FileSearchItem
  | CommandSearchItem;

export interface ProviderResult {
  items: SearchItem[];
  error?: string;
}

export interface ExtensionPreferences {
  defaultScope: string;
  searchPaths: string;
  maxFileDepth: string;
  maxFiles: string;
  includeHiddenFiles: boolean;
  enableApps: boolean;
  enableWindows: boolean;
  enableFiles: boolean;
  enableCommands: boolean;
}

export interface ParsedPreferences {
  defaultScope: SearchScope;
  searchPaths: string[];
  maxFileDepth: number;
  maxFiles: number;
  includeHiddenFiles: boolean;
  enableApps: boolean;
  enableWindows: boolean;
  enableFiles: boolean;
  enableCommands: boolean;
}
