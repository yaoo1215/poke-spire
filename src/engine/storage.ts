import { MAX_ASCENSION } from '../data/ascension';
import { BeastId, MetaProgress, RunState } from '../types/game';

export const RUN_SAVE_KEY = 'poke-spire-run-v4';
export const META_SAVE_KEY = 'poke-spire-meta-v1';

export const CURRENT_META_SCHEMA = 3;

export const DEFAULT_STARTERS = ['charmander', 'squirtle', 'bulbasaur', 'gastly', 'snivy', 'togepi'];

export const DEFAULT_BEAST_AFFINITY: Record<BeastId, number> = {
  raikou: 0,
  entei: 0,
  suicune: 0,
};

export const DEFAULT_META: MetaProgress = {
  schemaVersion: CURRENT_META_SCHEMA,
  maxUnlockedAscension: 0,
  clearedAscensions: [],
  unlockedPokemon: [...DEFAULT_STARTERS],
  redDefeated: false,
  mewtwoDefeated: false,
  arceusTrialLevel: 1,
  arceusBestByPokemon: {},
  beastAffinity: { ...DEFAULT_BEAST_AFFINITY },
  totalRuns: 0,
  totalWins: 0,
};

/**
 * 向前兼容的永久进度迁移函数：
 * 未来版本无论新增多少待解锁精灵或新统计字段，
 * 都会自动保留旧版本的全部解锁进度，绝不重置玩家心血！
 */
export function migrateMeta(raw: unknown): MetaProgress {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_META, unlockedPokemon: [...DEFAULT_STARTERS] };
  }
  const obj = raw as Partial<MetaProgress>;
  const existingUnlocked = Array.isArray(obj.unlockedPokemon)
    ? obj.unlockedPokemon.filter((x): x is string => typeof x === 'string')
    : [];
  const mergedUnlocked = Array.from(new Set([...DEFAULT_STARTERS, ...existingUnlocked]));
  const cleared = Array.isArray(obj.clearedAscensions)
    ? Array.from(
        new Set(
          obj.clearedAscensions.filter(
            (n): n is number => typeof n === 'number' && n >= 0 && n <= MAX_ASCENSION
          )
        )
      ).sort((a, b) => a - b)
    : [];

  const rawBest =
    obj.arceusBestByPokemon && typeof obj.arceusBestByPokemon === 'object'
      ? obj.arceusBestByPokemon
      : {};
  const arceusBestByPokemon: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawBest)) {
    if (typeof v === 'number' && v >= 1) {
      arceusBestByPokemon[k] = Math.floor(v);
    }
  }
  const rawAff =
    obj.beastAffinity && typeof obj.beastAffinity === 'object'
      ? (obj.beastAffinity as Partial<Record<BeastId, number>>)
      : {};
  const clampAff = (v: unknown) =>
    typeof v === 'number' ? Math.max(0, Math.min(3, Math.floor(v))) : 0;
  const beastAffinity: Record<BeastId, number> = {
    raikou: clampAff(rawAff.raikou),
    entei: clampAff(rawAff.entei),
    suicune: clampAff(rawAff.suicune),
  };
  if (
    beastAffinity.raikou >= 3 &&
    beastAffinity.entei >= 3 &&
    beastAffinity.suicune >= 3 &&
    !mergedUnlocked.includes('hooh')
  ) {
    mergedUnlocked.push('hooh');
  }

  return {
    schemaVersion: CURRENT_META_SCHEMA,
    maxUnlockedAscension: Math.max(
      0,
      Math.min(MAX_ASCENSION, typeof obj.maxUnlockedAscension === 'number' ? obj.maxUnlockedAscension : 0)
    ),
    clearedAscensions: cleared,
    unlockedPokemon: mergedUnlocked,
    redDefeated: Boolean(obj.redDefeated),
    mewtwoDefeated: Boolean(obj.mewtwoDefeated),
    arceusTrialLevel:
      typeof obj.arceusTrialLevel === 'number' && obj.arceusTrialLevel >= 1
        ? Math.floor(obj.arceusTrialLevel)
        : 1,
    arceusBestByPokemon,
    beastAffinity,
    totalRuns: typeof obj.totalRuns === 'number' && obj.totalRuns >= 0 ? obj.totalRuns : 0,
    totalWins: typeof obj.totalWins === 'number' && obj.totalWins >= 0 ? obj.totalWins : 0,
  };
}

export function loadMeta(): MetaProgress {
  try {
    const raw = localStorage.getItem(META_SAVE_KEY);
    if (!raw) return migrateMeta(null);
    return migrateMeta(JSON.parse(raw));
  } catch {
    return migrateMeta(null);
  }
}

export function saveMeta(meta: MetaProgress): void {
  try {
    localStorage.setItem(
      META_SAVE_KEY,
      JSON.stringify({ ...meta, schemaVersion: CURRENT_META_SCHEMA })
    );
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export function loadSavedRun(): RunState | null {
  try {
    const raw = localStorage.getItem(RUN_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RunState;
    if (!parsed || !parsed.deck || !parsed.map || parsed.screen === 'title' || !parsed.act) {
      return null;
    }
    return {
      ...parsed,
      rarePityOffset: typeof parsed.rarePityOffset === 'number' ? parsed.rarePityOffset : 0,
    };
  } catch {
    return null;
  }
}

export function exportMetaBackupCode(meta: MetaProgress): string {
  const json = JSON.stringify({ ...meta, schemaVersion: CURRENT_META_SCHEMA });
  const encoded = btoa(unescape(encodeURIComponent(json)));
  return `POKESPIRE:${encoded}`;
}

export function importMetaBackupCode(
  code: string,
  current: MetaProgress
): { ok: true; meta: MetaProgress } | { ok: false; error: string } {
  const trimmed = code.trim();
  if (!trimmed) {
    return { ok: false, error: '请输入备份码后再恢复。' };
  }
  try {
    let parsed: unknown;
    if (trimmed.startsWith('POKESPIRE:')) {
      const b64 = trimmed.slice('POKESPIRE:'.length).trim();
      const json = decodeURIComponent(escape(atob(b64)));
      parsed = JSON.parse(json);
    } else if (trimmed.startsWith('{')) {
      parsed = JSON.parse(trimmed);
    } else {
      return { ok: false, error: '备份码格式不正确（应以 POKESPIRE: 开头）。' };
    }

    const imported = migrateMeta(parsed);
    // 合并策略：取两者进度并集与最高值，避免误导入旧码导致已解锁内容回退！
    const mergedBest: Record<string, number> = { ...(current.arceusBestByPokemon ?? {}) };
    for (const [k, v] of Object.entries(imported.arceusBestByPokemon ?? {})) {
      mergedBest[k] = Math.max(mergedBest[k] ?? 0, v);
    }
    const curAff = current.beastAffinity ?? DEFAULT_BEAST_AFFINITY;
    const impAff = imported.beastAffinity ?? DEFAULT_BEAST_AFFINITY;
    const mergedAffinity: Record<BeastId, number> = {
      raikou: Math.max(curAff.raikou ?? 0, impAff.raikou ?? 0),
      entei: Math.max(curAff.entei ?? 0, impAff.entei ?? 0),
      suicune: Math.max(curAff.suicune ?? 0, impAff.suicune ?? 0),
    };
    const mergedUnlockedPokemon = Array.from(
      new Set([...current.unlockedPokemon, ...imported.unlockedPokemon])
    );
    if (
      mergedAffinity.raikou >= 3 &&
      mergedAffinity.entei >= 3 &&
      mergedAffinity.suicune >= 3 &&
      !mergedUnlockedPokemon.includes('hooh')
    ) {
      mergedUnlockedPokemon.push('hooh');
    }

    const merged: MetaProgress = {
      schemaVersion: CURRENT_META_SCHEMA,
      maxUnlockedAscension: Math.max(
        current.maxUnlockedAscension,
        imported.maxUnlockedAscension
      ),
      clearedAscensions: Array.from(
        new Set([...current.clearedAscensions, ...imported.clearedAscensions])
      ).sort((a, b) => a - b),
      unlockedPokemon: mergedUnlockedPokemon,
      redDefeated: current.redDefeated || imported.redDefeated,
      mewtwoDefeated: Boolean(current.mewtwoDefeated || imported.mewtwoDefeated),
      arceusTrialLevel: Math.max(current.arceusTrialLevel ?? 1, imported.arceusTrialLevel ?? 1),
      arceusBestByPokemon: mergedBest,
      beastAffinity: mergedAffinity,
      totalRuns: Math.max(current.totalRuns, imported.totalRuns),
      totalWins: Math.max(current.totalWins, imported.totalWins),
    };
    saveMeta(merged);
    return { ok: true, meta: merged };
  } catch {
    return { ok: false, error: '解析失败，请确认备份码复制完整。' };
  }
}
