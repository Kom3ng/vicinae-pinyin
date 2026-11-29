import { match } from "pinyin-pro";
import type { SearchField } from "../types";

export type PinyinMatchType =
  | "exact"
  | "prefix"
  | "substring"
  | "pinyin-continuous"
  | "pinyin-fuzzy"
  | "ascii-fuzzy";

export interface PinyinMatchResult {
  score: number;
  indices: number[];
  matchType: PinyinMatchType;
}

const ASCII_ONLY_REGEX = /^[\x20-\x7e]+$/;

function rangeIndices(start: number, length: number): number[] {
  const result: number[] = [];
  for (let i = 0; i < length; i += 1) {
    result.push(start + i);
  }
  return result;
}

function computePositionScore(
  indices: number[],
  textLength: number,
  baseScore: number
): number {
  if (indices.length === 0) {
    return baseScore;
  }
  const first = indices[0];
  const last = indices[indices.length - 1];
  const span = last - first + 1;
  const startBonus = first === 0 ? 40 : Math.max(0, 24 - first * 2);
  const spanPenalty = Math.max(0, span - indices.length) * 6;
  const lengthPenalty = Math.min(35, Math.max(0, textLength - indices.length));
  return Math.max(1, baseScore + startBonus - spanPenalty - lengthPenalty);
}

/**
 * Fallback ASCII subsequence matcher for abbreviations like "vsc" -> "VSCode".
 */
function matchAsciiSubsequence(
  textLower: string,
  tokenLower: string
): number[] | null {
  const indices: number[] = [];
  let cursor = 0;

  for (let i = 0; i < tokenLower.length; i += 1) {
    const ch = tokenLower[i];
    if (ch === " ") {
      continue;
    }
    const found = textLower.indexOf(ch, cursor);
    if (found === -1) {
      return null;
    }
    indices.push(found);
    cursor = found + 1;
  }

  return indices.length > 0 ? indices : null;
}

/**
 * Match a single non-empty query token against a candidate text string.
 * Evaluates exact, prefix, substring, continuous Pinyin, non-continuous Pinyin,
 * and ASCII subsequence matches in descending priority order.
 */
export function matchSingleToken(
  text: string,
  token: string
): PinyinMatchResult | null {
  const trimmedToken = token.trim();
  if (!text || !trimmedToken) {
    return null;
  }

  const textLower = text.toLowerCase();
  const tokenLower = trimmedToken.toLowerCase();

  // 1. Exact case-insensitive match
  if (textLower === tokenLower) {
    return {
      score: 1000,
      indices: rangeIndices(0, text.length),
      matchType: "exact",
    };
  }

  // 2. Direct prefix match
  if (textLower.startsWith(tokenLower)) {
    const lengthPenalty = Math.min(30, text.length - trimmedToken.length);
    return {
      score: 850 - lengthPenalty,
      indices: rangeIndices(0, trimmedToken.length),
      matchType: "prefix",
    };
  }

  // 3. Direct substring match
  const subIndex = textLower.indexOf(tokenLower);
  if (subIndex !== -1) {
    const indexPenalty = Math.min(60, subIndex * 3);
    const lengthPenalty = Math.min(30, text.length - trimmedToken.length);
    return {
      score: 700 - indexPenalty - lengthPenalty,
      indices: rangeIndices(subIndex, trimmedToken.length),
      matchType: "substring",
    };
  }

  // 4. Pinyin continuous match (supports full pinyin, initials, partial syllables, polyphones)
  const continuousIndices = match(text, trimmedToken, {
    continuous: true,
    precision: "start",
    insensitive: true,
    v: true,
  });
  if (continuousIndices && continuousIndices.length > 0) {
    return {
      score: computePositionScore(continuousIndices, text.length, 620),
      indices: continuousIndices,
      matchType: "pinyin-continuous",
    };
  }

  // 5. Pinyin non-continuous match
  const fuzzyIndices = match(text, trimmedToken, {
    continuous: false,
    precision: "start",
    insensitive: true,
    v: true,
  });
  if (fuzzyIndices && fuzzyIndices.length > 0) {
    return {
      score: computePositionScore(fuzzyIndices, text.length, 460),
      indices: fuzzyIndices,
      matchType: "pinyin-fuzzy",
    };
  }

  // 6. Fallback ASCII subsequence match for Latin abbreviations (e.g. "vsc" -> "VSCode")
  if (ASCII_ONLY_REGEX.test(tokenLower)) {
    const asciiIndices = matchAsciiSubsequence(textLower, tokenLower);
    if (asciiIndices) {
      return {
        score: computePositionScore(asciiIndices, text.length, 300),
        indices: asciiIndices,
        matchType: "ascii-fuzzy",
      };
    }
  }

  return null;
}

/**
 * Match a potentially multi-token query string against a single candidate text.
 * All whitespace-separated tokens must match the text.
 */
export function matchPinyin(
  text: string,
  query: string
): PinyinMatchResult | null {
  const tokens = query.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0 || !text) {
    return null;
  }

  if (tokens.length === 1) {
    return matchSingleToken(text, tokens[0]);
  }

  const allIndices = new Set<number>();
  let totalScore = 0;
  let worstRank = 0;
  let worstMatch: PinyinMatchType = "exact";

  const rankOrder: Record<PinyinMatchType, number> = {
    exact: 0,
    prefix: 1,
    substring: 2,
    "pinyin-continuous": 3,
    "pinyin-fuzzy": 4,
    "ascii-fuzzy": 5,
  };

  for (const token of tokens) {
    const res = matchSingleToken(text, token);
    if (!res) {
      return null;
    }
    totalScore += res.score;
    for (const idx of res.indices) {
      allIndices.add(idx);
    }
    if (rankOrder[res.matchType] > worstRank) {
      worstRank = rankOrder[res.matchType];
      worstMatch = res.matchType;
    }
  }

  return {
    score: Math.round(totalScore / tokens.length),
    indices: Array.from(allIndices).sort((a, b) => a - b),
    matchType: worstMatch,
  };
}

/**
 * Score a multi-field search item against a query string.
 * Every token in the query must match at least one field.
 * Returns the sum of best weighted token scores, or null if any token fails to match.
 */
export function scoreSearchItem(
  fields: SearchField[],
  query: string
): number | null {
  const tokens = query.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0 || fields.length === 0) {
    return null;
  }

  let totalWeightedScore = 0;

  for (const token of tokens) {
    let bestTokenScore: number | null = null;

    for (const field of fields) {
      if (!field.text) {
        continue;
      }
      const res = matchSingleToken(field.text, token);
      if (res) {
        const weighted = res.score * field.weight;
        if (bestTokenScore === null || weighted > bestTokenScore) {
          bestTokenScore = weighted;
        }
      }
    }

    if (bestTokenScore === null) {
      return null;
    }

    totalWeightedScore += bestTokenScore;
  }

  return totalWeightedScore;
}
