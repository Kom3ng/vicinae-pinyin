import { getPreferenceValues } from "@vicinae/api";
import type { ExtensionPreferences, ParsedPreferences } from "../types";
import { normalizePreferences } from "./preferences-parser";

export * from "./preferences-parser";

export function readPreferences(): ParsedPreferences {
  const raw = getPreferenceValues<ExtensionPreferences>();
  return normalizePreferences(raw);
}
