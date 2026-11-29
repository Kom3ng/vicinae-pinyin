import {
  Action,
  ActionPanel,
  Color,
  Icon,
  Keyboard,
  List,
  Toast,
  closeMainWindow,
  open,
  openExtensionPreferences,
  showInFileBrowser,
  showToast,
  type LaunchProps,
} from "@vicinae/api";
import { useCallback, useEffect, useMemo, useState } from "react";
import { scoreSearchItem } from "./lib/pinyin";
import { parseScope, readPreferences } from "./lib/preferences";
import { launchApp, loadAppItems } from "./providers/apps";
import {
  launchVicinaeCommand,
  loadCommandItems,
} from "./providers/commands";
import { loadFileItems } from "./providers/files";
import { focusWindowItem, loadWindowItems } from "./providers/windows";
import type {
  ItemKind,
  ParsedPreferences,
  ProviderResult,
  SearchItem,
  SearchScope,
} from "./types";

interface ProviderState {
  items: SearchItem[];
  loading: boolean;
  error?: string;
}

interface SectionGroup {
  kind: ItemKind;
  title: string;
  items: SearchItem[];
  topScore: number;
}

const SECTION_TITLES: Record<ItemKind, string> = {
  window: "打开的窗口",
  app: "已安装应用",
  command: "Vicinae 命令",
  file: "本地文件与目录",
};

const DEFAULT_SECTION_ORDER: ItemKind[] = ["window", "app", "command", "file"];

const SCOPE_OPTIONS: Array<{ title: string; value: SearchScope; icon: Icon }> =
  [
    { title: "全部类别", value: "all", icon: Icon.MagnifyingGlass },
    { title: "已安装应用", value: "app", icon: Icon.AppWindowGrid2x2 },
    { title: "打开的窗口", value: "window", icon: Icon.SwitchWindows },
    { title: "本地文件", value: "file", icon: Icon.Folder },
    { title: "Vicinae 命令", value: "command", icon: Icon.Terminal },
  ];

const IDLE_STATE: ProviderState = { items: [], loading: false };

function initialProviderState(enabled: boolean): ProviderState {
  return { items: [], loading: enabled };
}

function isScopeEnabled(kind: ItemKind, prefs: ParsedPreferences): boolean {
  switch (kind) {
    case "app":
      return prefs.enableApps;
    case "window":
      return prefs.enableWindows;
    case "file":
      return prefs.enableFiles;
    case "command":
      return prefs.enableCommands;
  }
}

function buildAccessoryTag(item: SearchItem): List.Item.Accessory[] {
  if (!item.accessoryText) {
    return [];
  }

  let color: Color;
  switch (item.kind) {
    case "window":
      color = item.active ? Color.Green : Color.Blue;
      break;
    case "app":
      color = Color.Purple;
      break;
    case "command":
      color = Color.Orange;
      break;
    case "file":
      color = item.file.isDirectory ? Color.Yellow : Color.SecondaryText;
      break;
  }

  return [
    {
      tag: {
        value: item.accessoryText,
        color,
      },
    },
  ];
}

async function runWithErrorToast(
  errorTitle: string,
  action: () => Promise<void>
): Promise<void> {
  try {
    await action();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await showToast({
      style: Toast.Style.Failure,
      title: errorTitle,
      message,
    });
  }
}

function ItemActions({
  item,
  onRefreshAll,
  onRefreshFiles,
}: {
  item: SearchItem;
  onRefreshAll: () => void;
  onRefreshFiles: () => void;
}) {
  const commonRefresh = (
    <ActionPanel.Section title="索引与设置">
      <Action
        title="刷新全部索引"
        icon={Icon.ArrowClockwise}
        shortcut={Keyboard.Shortcut.Common.Refresh}
        onAction={onRefreshAll}
      />
      <Action
        title="强制刷新文件索引"
        icon={Icon.Folder}
        shortcut={{ key: "r", modifiers: ["ctrl", "shift"] }}
        onAction={onRefreshFiles}
      />
      <Action
        title="打开扩展设置"
        icon={Icon.Cog}
        shortcut={{ key: ",", modifiers: ["ctrl"] }}
        onAction={() => openExtensionPreferences()}
      />
    </ActionPanel.Section>
  );

  switch (item.kind) {
    case "app":
      return (
        <ActionPanel>
          <ActionPanel.Section>
            <Action
              title="启动应用"
              icon={Icon.Play}
              onAction={() =>
                runWithErrorToast("启动应用失败", async () => {
                  await launchApp(item.app, false);
                  await closeMainWindow({ clearRootSearch: true });
                })
              }
            />
            <Action
              title="启动新实例"
              icon={Icon.AppWindow}
              shortcut={{ key: "return", modifiers: ["shift"] }}
              onAction={() =>
                runWithErrorToast("启动新实例失败", async () => {
                  await launchApp(item.app, true);
                  await closeMainWindow({ clearRootSearch: true });
                })
              }
            />
          </ActionPanel.Section>
          <ActionPanel.Section>
            <Action.CopyToClipboard
              title="复制应用名称"
              content={item.app.name}
            />
            <Action.CopyToClipboard
              title="复制应用路径"
              content={item.app.path}
            />
          </ActionPanel.Section>
          {commonRefresh}
        </ActionPanel>
      );

    case "window":
      return (
        <ActionPanel>
          <ActionPanel.Section>
            <Action
              title="切换到此窗口"
              icon={Icon.SwitchWindows}
              onAction={() =>
                runWithErrorToast("切换窗口失败", async () => {
                  const focused = await focusWindowItem(item.window);
                  if (!focused) {
                    await showToast({
                      style: Toast.Style.Failure,
                      title: "无法聚焦该窗口",
                      message: "当前桌面环境可能不支持聚焦此窗口或窗口已关闭",
                    });
                    return;
                  }
                  await closeMainWindow({ clearRootSearch: true });
                })
              }
            />
          </ActionPanel.Section>
          <ActionPanel.Section>
            <Action.CopyToClipboard
              title="复制窗口标题"
              content={item.title}
            />
            {item.window.application?.name ? (
              <Action.CopyToClipboard
                title="复制所属应用名称"
                content={item.window.application.name}
              />
            ) : null}
          </ActionPanel.Section>
          {commonRefresh}
        </ActionPanel>
      );

    case "file":
      return (
        <ActionPanel>
          <ActionPanel.Section>
            <Action
              title={item.file.isDirectory ? "打开目录" : "打开文件"}
              icon={item.file.isDirectory ? Icon.Folder : Icon.BlankDocument}
              onAction={() =>
                runWithErrorToast("打开文件失败", async () => {
                  await open(item.file.fullPath);
                  await closeMainWindow({ clearRootSearch: true });
                })
              }
            />
            <Action
              title="在文件管理器中显示"
              icon={Icon.Finder}
              shortcut={{ key: "o", modifiers: ["ctrl", "shift"] }}
              onAction={() =>
                runWithErrorToast("打开文件管理器失败", async () => {
                  await showInFileBrowser(item.file.fullPath, {
                    select: true,
                  });
                  await closeMainWindow({ clearRootSearch: true });
                })
              }
            />
          </ActionPanel.Section>
          <ActionPanel.Section>
            <Action.CopyToClipboard
              title="复制完整路径"
              content={item.file.fullPath}
            />
            <Action.CopyToClipboard
              title="复制文件名"
              content={item.file.name}
            />
          </ActionPanel.Section>
          {commonRefresh}
        </ActionPanel>
      );

    case "command":
      return (
        <ActionPanel>
          <ActionPanel.Section>
            <Action
              title="执行命令"
              icon={Icon.Terminal}
              onAction={() =>
                runWithErrorToast("执行命令失败", async () => {
                  await launchVicinaeCommand(item.command.entrypoint);
                })
              }
            />
          </ActionPanel.Section>
          <ActionPanel.Section>
            <Action.CopyToClipboard
              title="复制命令 Entrypoint"
              content={item.command.entrypoint}
            />
            <Action.CopyToClipboard
              title="复制命令标题"
              content={item.command.title}
            />
          </ActionPanel.Section>
          {commonRefresh}
        </ActionPanel>
      );
  }
}

export default function PinyinSearchCommand(props: LaunchProps) {
  const prefs = useMemo(() => readPreferences(), []);

  const [searchText, setSearchText] = useState<string>(
    props.fallbackText ?? ""
  );
  const [scope, setScope] = useState<SearchScope>(prefs.defaultScope);

  const [appsState, setAppsState] = useState<ProviderState>(() =>
    initialProviderState(prefs.enableApps)
  );
  const [windowsState, setWindowsState] = useState<ProviderState>(() =>
    initialProviderState(prefs.enableWindows)
  );
  const [filesState, setFilesState] = useState<ProviderState>(() =>
    initialProviderState(prefs.enableFiles)
  );
  const [commandsState, setCommandsState] = useState<ProviderState>(() =>
    initialProviderState(prefs.enableCommands)
  );

  const runProvider = useCallback(
    (
      enabled: boolean,
      loader: () => Promise<ProviderResult>,
      setter: (next: ProviderState) => void,
      isCancelled: () => boolean
    ) => {
      if (!enabled) {
        setter(IDLE_STATE);
        return;
      }
      setter({ items: [], loading: true });
      loader()
        .then((res) => {
          if (!isCancelled()) {
            setter({ items: res.items, loading: false, error: res.error });
          }
        })
        .catch((err) => {
          if (!isCancelled()) {
            const message = err instanceof Error ? err.message : String(err);
            setter({ items: [], loading: false, error: message });
          }
        });
    },
    []
  );

  const refreshAll = useCallback(
    (forceFiles = false, isCancelled: () => boolean = () => false) => {
      runProvider(prefs.enableApps, loadAppItems, setAppsState, isCancelled);
      runProvider(
        prefs.enableWindows,
        loadWindowItems,
        setWindowsState,
        isCancelled
      );
      runProvider(
        prefs.enableFiles,
        () => loadFileItems(prefs, forceFiles),
        setFilesState,
        isCancelled
      );
      runProvider(
        prefs.enableCommands,
        loadCommandItems,
        setCommandsState,
        isCancelled
      );
    },
    [prefs, runProvider]
  );

  const refreshFilesOnly = useCallback(async () => {
    if (!prefs.enableFiles) {
      await showToast({
        style: Toast.Style.Failure,
        title: "本地文件搜索已关闭",
        message: "请在扩展设置中启用 Local Files",
      });
      return;
    }

    setFilesState((prev) => ({ ...prev, loading: true }));
    const toast = await showToast({
      style: Toast.Style.Animated,
      title: "正在刷新本地文件索引...",
    });

    try {
      const res = await loadFileItems(prefs, true);
      setFilesState({ items: res.items, loading: false, error: res.error });
      if (res.error) {
        toast.style = Toast.Style.Failure;
        toast.title = "刷新本地文件索引失败";
        toast.message = res.error;
      } else {
        toast.style = Toast.Style.Success;
        toast.title = `已刷新 ${res.items.length} 个文件与目录`;
        toast.message = undefined;
      }
      await toast.update();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setFilesState((prev) => ({ ...prev, loading: false, error: message }));
      toast.style = Toast.Style.Failure;
      toast.title = "刷新本地文件索引失败";
      toast.message = message;
      await toast.update();
    }
  }, [prefs]);

  useEffect(() => {
    let cancelled = false;
    refreshAll(false, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [refreshAll]);

  const providerStates: Record<ItemKind, ProviderState> = useMemo(
    () => ({
      window: windowsState,
      app: appsState,
      command: commandsState,
      file: filesState,
    }),
    [windowsState, appsState, commandsState, filesState]
  );

  const isLoading = useMemo(() => {
    if (scope === "all") {
      return DEFAULT_SECTION_ORDER.some(
        (kind) => isScopeEnabled(kind, prefs) && providerStates[kind].loading
      );
    }
    return isScopeEnabled(scope, prefs) && providerStates[scope].loading;
  }, [scope, prefs, providerStates]);

  const activeErrors = useMemo(() => {
    const kinds = scope === "all" ? DEFAULT_SECTION_ORDER : [scope];
    return kinds
      .map((kind) => providerStates[kind].error)
      .filter((err): err is string => Boolean(err));
  }, [scope, providerStates]);

  const sections = useMemo<SectionGroup[]>(() => {
    const query = searchText.trim();
    const targetKinds: ItemKind[] =
      scope === "all" ? DEFAULT_SECTION_ORDER : [scope];
    const perSectionCap = scope === "all" ? (query ? 25 : 15) : 100;

    if (!query) {
      const groups: SectionGroup[] = [];
      for (const kind of targetKinds) {
        if (!isScopeEnabled(kind, prefs)) {
          continue;
        }
        const items = providerStates[kind].items.slice(0, perSectionCap);
        if (items.length > 0) {
          groups.push({
            kind,
            title: SECTION_TITLES[kind],
            items,
            topScore: 0,
          });
        }
      }
      return groups;
    }

    const scoredGroups: SectionGroup[] = [];
    for (const kind of targetKinds) {
      if (!isScopeEnabled(kind, prefs)) {
        continue;
      }
      const scored: Array<{ item: SearchItem; score: number }> = [];
      for (const item of providerStates[kind].items) {
        const score = scoreSearchItem(item.searchFields, query);
        if (score !== null) {
          scored.push({ item, score });
        }
      }
      if (scored.length === 0) {
        continue;
      }

      scored.sort((a, b) => {
        if (b.score !== a.score) {
          return b.score - a.score;
        }
        return a.item.title.localeCompare(b.item.title, "zh-CN");
      });

      scoredGroups.push({
        kind,
        title: SECTION_TITLES[kind],
        items: scored.slice(0, perSectionCap).map((entry) => entry.item),
        topScore: scored[0].score,
      });
    }

    if (scope === "all") {
      scoredGroups.sort((a, b) => b.topScore - a.topScore);
    }

    return scoredGroups;
  }, [searchText, scope, prefs, providerStates]);

  const emptyDescription = useMemo(() => {
    if (scope !== "all" && !isScopeEnabled(scope, prefs)) {
      return `「${SECTION_TITLES[scope]}」搜索已在扩展设置中关闭，可在设置中重新启用。`;
    }
    if (activeErrors.length > 0 && sections.length === 0) {
      return `部分数据源加载受限：${activeErrors[0]}`;
    }
    if (searchText.trim()) {
      return "尝试输入全拼（如 weixin）、首字母（如 wx）、多音字拼音或空格分词。";
    }
    return "支持按全拼、首字母、部分拼音和空格分词检索应用、窗口、文件与命令。";
  }, [scope, prefs, activeErrors, sections.length, searchText]);

  const globalActions = (
    <ActionPanel>
      <Action
        title="刷新全部索引"
        icon={Icon.ArrowClockwise}
        shortcut={Keyboard.Shortcut.Common.Refresh}
        onAction={() => refreshAll(true)}
      />
      <Action
        title="打开扩展设置"
        icon={Icon.Cog}
        shortcut={{ key: ",", modifiers: ["ctrl"] }}
        onAction={() => openExtensionPreferences()}
      />
    </ActionPanel>
  );

  return (
    <List
      filtering={false}
      isLoading={isLoading}
      searchText={searchText}
      onSearchTextChange={setSearchText}
      searchBarPlaceholder="输入拼音、首字母或关键词搜索应用、窗口、文件、命令..."
      actions={globalActions}
      searchBarAccessory={
        <List.Dropdown
          tooltip="筛选搜索范围"
          value={scope}
          onChange={(value) => setScope(parseScope(value))}
        >
          {SCOPE_OPTIONS.map((option) => (
            <List.Dropdown.Item
              key={option.value}
              title={option.title}
              value={option.value}
              icon={option.icon}
            />
          ))}
        </List.Dropdown>
      }
    >
      {sections.length === 0 && !isLoading ? (
        <List.EmptyView
          icon={Icon.MagnifyingGlass}
          title={searchText.trim() ? "未找到匹配的拼音结果" : "暂无可展示项目"}
          description={emptyDescription}
          actions={globalActions}
        />
      ) : (
        sections.map((section) => (
          <List.Section
            key={section.kind}
            title={section.title}
            subtitle={`${section.items.length} 项`}
          >
            {section.items.map((item) => (
              <List.Item
                key={item.id}
                id={item.id}
                title={item.title}
                subtitle={item.subtitle}
                icon={item.icon}
                active={item.active}
                accessories={buildAccessoryTag(item)}
                actions={
                  <ItemActions
                    item={item}
                    onRefreshAll={() => refreshAll(true)}
                    onRefreshFiles={refreshFilesOnly}
                  />
                }
              />
            ))}
          </List.Section>
        ))
      )}
    </List>
  );
}
