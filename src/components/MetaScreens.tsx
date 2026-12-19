import React, { useState } from 'react';
import {
  ArrowRight,
  Bell,
  ChevronLeft,
  ChevronRight,
  Coins,
  Copy,
  Crown,
  Flame,
  Gift,
  HeartPulse,
  Lock,
  Save,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
} from 'lucide-react';
import { getAscensionInfo, MAX_ASCENSION } from '../data/ascension';
import {
  CHANGELOG_ENTRIES,
  CHANGELOG_SEEN_KEY,
  LATEST_CHANGELOG_VERSION,
} from '../data/changelog';
import { BEAST_BLESSING_INFO, CREATION_BLESSINGS, getEventDef } from '../data/events';
import { getHeldItem } from '../data/items';
import { getPokemonLine, getPokemonStage, STARTER_ORDER } from '../data/pokemon';
import { createCardInstance } from '../engine/runEngine';
import { exportMetaBackupCode } from '../engine/storage';
import { BeastId, CardInstance, CreationBlessingId, MetaProgress, RunState } from '../types/game';
import { CardView } from './CardView';
import { DeckModal } from './DeckModal';
import { PokemonSprite } from './PokemonSprite';

/* ==================== Redesigned Minimal Indie Title Screen ==================== */
interface TitleScreenProps {
  selectedStarter: string;
  selectedAscension: number;
  selectedMewtwoMode: boolean;
  selectedArceusMode: boolean;
  meta: MetaProgress;
  hasSavedRun: boolean;
  savedRunSummary?: string;
  onChangeStarter: (lineId: string) => void;
  onChangeAscension: (level: number) => void;
  onToggleMewtwoMode: (enabled: boolean) => void;
  onToggleArceusMode: (enabled: boolean) => void;
  onImportBackup: (code: string) => { ok: boolean; message: string };
  onStart: () => void;
  onResume: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedStarter,
  selectedAscension,
  selectedMewtwoMode,
  selectedArceusMode,
  meta,
  hasSavedRun,
  savedRunSummary,
  onChangeStarter,
  onChangeAscension,
  onToggleMewtwoMode,
  onToggleArceusMode,
  onImportBackup,
  onStart,
  onResume,
}) => {
  const [backupOpen, setBackupOpen] = useState(false);
  const [importInput, setImportInput] = useState('');
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [hasUnreadChangelog, setHasUnreadChangelog] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CHANGELOG_SEEN_KEY) !== LATEST_CHANGELOG_VERSION;
    } catch {
      return false;
    }
  });
  const [changelogOpen, setChangelogOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CHANGELOG_SEEN_KEY) !== LATEST_CHANGELOG_VERSION;
    } catch {
      return false;
    }
  });

  const handleCloseChangelog = () => {
    setChangelogOpen(false);
    setHasUnreadChangelog(false);
    try {
      localStorage.setItem(CHANGELOG_SEEN_KEY, LATEST_CHANGELOG_VERSION);
    } catch {
      // Ignore storage errors
    }
  };
  const STARTERS_PER_PAGE = 6;
  const totalStarterPages = Math.max(1, Math.ceil(STARTER_ORDER.length / STARTERS_PER_PAGE));
  const selectedStarterIdx = STARTER_ORDER.indexOf(
    selectedStarter as (typeof STARTER_ORDER)[number]
  );
  const [starterPage, setStarterPage] = useState<number>(() =>
    selectedStarterIdx >= 0 ? Math.floor(selectedStarterIdx / STARTERS_PER_PAGE) : 0
  );
  const pageStarters = STARTER_ORDER.slice(
    starterPage * STARTERS_PER_PAGE,
    starterPage * STARTERS_PER_PAGE + STARTERS_PER_PAGE
  );

  const mewtwoModeUnlocked = meta.redDefeated || meta.clearedAscensions.includes(5);
  const arceusModeUnlocked = Boolean(meta.mewtwoDefeated);
  const currentArceusLv = meta.arceusTrialLevel ?? 1;
  const arceusHpPct = Math.round(Math.pow(1.08, currentArceusLv - 1) * 100);
  const arceusDmgPct = Math.round(Math.pow(1.05, currentArceusLv - 1) * 100);
  const effectiveAscension = selectedMewtwoMode || selectedArceusMode ? 5 : selectedAscension;
  const ascInfo = getAscensionInfo(effectiveAscension);
  const canIncrease = selectedAscension < MAX_ASCENSION;
  const isLocked =
    !selectedMewtwoMode && !selectedArceusMode && selectedAscension > meta.maxUnlockedAscension;
  const isStarterLocked = !meta.unlockedPokemon.includes(selectedStarter);
  const activeLine = getPokemonLine(selectedStarter);
  const heroStage =
    activeLine.stages[Math.min(activeLine.stages.length - 1, meta.redDefeated ? 3 : 2)];
  const backupCode = exportMetaBackupCode(meta);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(backupCode);
      setBackupMsg('✅ 备份码已复制！以后换设备或清缓存后粘贴即可恢复。');
    } catch {
      setBackupMsg('请长按或全选下方文本框手动复制备份码。');
    }
  };

  const handleRestore = () => {
    const res = onImportBackup(importInput);
    setBackupMsg(res.ok ? `✅ ${res.message}` : `❌ ${res.message}`);
    if (res.ok) setImportInput('');
  };

  return (
    <main className={`title-screen title-atmospheric theme-${activeLine.primaryType}`}>
      <div className="ember-field" aria-hidden="true">
        <span className="ember-dot e1" />
        <span className="ember-dot e2" />
        <span className="ember-dot e3" />
        <span className="ember-dot e4" />
        <span className="ember-dot e5" />
        <span className="ember-dot e6" />
      </div>

      <div className="title-hero-shell">
        <div className="title-stage-pedestal">
          <div
            className="pedestal-glow"
            style={{
              background: `radial-gradient(circle, ${activeLine.accentColor}66 0%, transparent 72%)`,
            }}
          />
          <div className="hero-center">
            <PokemonSprite
              dexId={heroStage.dexId}
              name={heroStage.name}
              size={138}
              isTerastal={heroStage.isTerastal}
              terastalType={heroStage.terastalType}
            />
          </div>
        </div>

        <div className="title-emblem">
          <div className="title-kicker" style={{ color: activeLine.accentColor }}>
            KANTO LEAGUE DECKBUILDER
          </div>
          <h1 className="title-heading-clean">宝可梦尖塔</h1>
          <div className="title-meta-row">
            {currentArceusLv > 1 && (
              <span
                className="meta-crown-pill"
                style={{ borderColor: '#facc15', color: '#fef08a', background: 'rgba(250, 204, 21, 0.14)' }}
              >
                ✨ 创世试炼已征服 Lv.{currentArceusLv - 1}
              </span>
            )}
            {meta.mewtwoDefeated && (
              <span className="meta-crown-pill" style={{ borderColor: '#e879f9', color: '#f5d0fe' }}>
                🧬 心智支配破除者
              </span>
            )}
            {meta.redDefeated && (
              <span className="meta-crown-pill">
                <Crown size={13} /> 白银山传奇征服者
              </span>
            )}
            {meta.totalWins > 0 && (
              <span className="meta-stat-pill">
                通关 {meta.totalWins} 次 · 已解锁 Lv.{meta.maxUnlockedAscension}
              </span>
            )}
          </div>
        </div>

        {/* Starter Selection (Paginated: 6 Starters per page) */}
        <div className="starter-picker" role="radiogroup" aria-label="选择初始宝可梦">
          {pageStarters.map((id) => {
            const line = getPokemonLine(id);
            const st0 = line.stages[0];
            const active = selectedStarter === id;
            const locked = !meta.unlockedPokemon.includes(id);
            const arceusBest = meta.arceusBestByPokemon?.[id] ?? 0;
            const beastsDone = (['raikou', 'entei', 'suicune'] as BeastId[]).filter(
              (b) => (meta.beastAffinity?.[b] ?? 0) >= 3
            ).length;
            const lockHint =
              id === 'hooh'
                ? `集齐三圣兽祝福解锁 (${beastsDone}/3)`
                : '通关超梦异变解锁';
            return (
              <button
                key={id}
                type="button"
                className={`starter-card starter-${line.primaryType} starter-${id} ${active ? 'active' : ''} ${locked ? 'locked' : ''}`}
                onClick={() => onChangeStarter(id)}
                aria-pressed={active}
              >
                <div style={{ position: 'relative' }}>
                  <PokemonSprite dexId={st0.dexId} name={st0.name} size={58} />
                  {locked && (
                    <span className="starter-lock-badge" title={lockHint}>
                      <Lock size={12} />
                    </span>
                  )}
                  {arceusBest > 0 && (
                    <span
                      className="starter-arceus-badge"
                      title={`创世试炼最高通关：Lv.${arceusBest}`}
                    >
                      ✨Lv.{arceusBest}
                    </span>
                  )}
                </div>
                <div className="starter-name">{st0.name}</div>
                <div className="starter-tag">
                  {locked ? lockHint : line.tagline}
                </div>
              </button>
            );
          })}
        </div>

        {totalStarterPages > 1 && (
          <div className="starter-pagination" aria-label="宝可梦翻页">
            <button
              type="button"
              className="btn btn-compact"
              disabled={starterPage <= 0}
              onClick={() => setStarterPage((p) => Math.max(0, p - 1))}
            >
              <ChevronLeft size={15} /> 上一页
            </button>
            <div className="starter-page-dots">
              {Array.from({ length: totalStarterPages }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`starter-page-dot ${idx === starterPage ? 'active' : ''}`}
                  onClick={() => setStarterPage(idx)}
                  aria-label={`第 ${idx + 1} 页`}
                />
              ))}
              <span className="starter-page-label">
                第 {starterPage + 1} / {totalStarterPages} 页（共 {STARTER_ORDER.length} 只）
              </span>
            </div>
            <button
              type="button"
              className="btn btn-compact"
              disabled={starterPage >= totalStarterPages - 1}
              onClick={() => setStarterPage((p) => Math.min(totalStarterPages - 1, p + 1))}
            >
              下一页 <ChevronRight size={15} />
            </button>
          </div>
        )}

        {/* Independent Mewtwo Anomaly Mode Switch */}
        <button
          type="button"
          className={`mewtwo-mode-toggle ${selectedMewtwoMode ? 'active' : ''}`}
          disabled={!mewtwoModeUnlocked}
          onClick={() => onToggleMewtwoMode(!selectedMewtwoMode)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>{mewtwoModeUnlocked ? '🧬' : '🔒'}</span>
            <strong>超梦异变模式 · 心智支配</strong>
            <span className={`mode-pill ${selectedMewtwoMode ? 'on' : ''}`}>
              {!mewtwoModeUnlocked ? '未解锁' : selectedMewtwoMode ? '已开启' : '关闭'}
            </span>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
            {!mewtwoModeUnlocked
              ? '击败赤红或通关 Lv.5 后解锁（Lv.5 规则 + 自身镜像战 + 超梦二阶段终战，通关解锁超梦）'
              : selectedMewtwoMode
                ? '已启用 Lv.5 试炼规则：对抗被超梦支配的四天王与冠军，随后直面自身镜像与 Mega 超梦 Y！'
                : '点击开启独立终极挑战模式，击败超梦后永久解锁可选角色【超梦】'}
          </div>
        </button>

        {/* Independent Trial of Arceus Mode Switch (No manual level selector, always highest tier) */}
        <button
          type="button"
          className={`arceus-mode-toggle ${selectedArceusMode ? 'active' : ''}`}
          disabled={!arceusModeUnlocked}
          onClick={() => onToggleArceusMode(!selectedArceusMode)}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>{arceusModeUnlocked ? '✨' : '🔒'}</span>
            <strong>
              阿尔宙斯的试炼 · 试炼 Lv.{currentArceusLv}
            </strong>
            <span className={`mode-pill ${selectedArceusMode ? 'on' : ''}`}>
              {!arceusModeUnlocked ? '未解锁' : selectedArceusMode ? '已开启' : '关闭'}
            </span>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
            {!arceusModeUnlocked
              ? '击败「超梦异变模式」终战超梦后解锁（开局创世赐福 + 三龙神守护者 + 无上限递增阿尔宙斯）'
              : selectedArceusMode
                ? `当前最高试炼 Lv.${currentArceusLv}（阿尔宙斯血量 ${arceusHpPct}% · 攻击 ${arceusDmgPct}%，过关后自动升至 Lv.${currentArceusLv + 1}）`
                : `挑战帝牙卢卡 / 帕路奇亚 / 骑拉帝纳，满血直面四石板轮换的创世神阿尔宙斯（当前 Lv.${currentArceusLv}）`}
          </div>
          {arceusModeUnlocked && (
            <div className="beast-affinity-row">
              {(['raikou', 'entei', 'suicune'] as BeastId[]).map((bid) => {
                const info = BEAST_BLESSING_INFO[bid];
                const aff = meta.beastAffinity?.[bid] ?? 0;
                const unlocked = aff >= 3;
                return (
                  <span
                    key={bid}
                    className={`beast-chip ${unlocked ? 'unlocked' : ''}`}
                    title={`${info.name}（${aff}/3）· ${unlocked ? `已解锁【${info.blessingTitle}】：${info.blessingDesc}` : `在试炼随机事件中帮助 3 次解锁【${info.blessingTitle}】`}`}
                  >
                    {info.icon} {info.name} {aff}/3{unlocked ? ' ✓' : ''}
                  </span>
                );
              })}
            </div>
          )}
        </button>

        {/* Clean Ascension Selector */}
        {!selectedMewtwoMode && !selectedArceusMode && (
          <div className="ascension-selector">
            <button
              type="button"
              className="asc-arrow-btn"
              disabled={selectedAscension <= 0}
              onClick={() => onChangeAscension(selectedAscension - 1)}
              aria-label="降低难度"
            >
              <ChevronLeft size={18} />
            </button>

            <div className="asc-center-info">
              <div className="asc-title">
                {isLocked && <Lock size={14} />}
                <span>{ascInfo.name}</span>
              </div>
              <div className="asc-desc">
                {isLocked
                  ? `通关 Lv.${selectedAscension - 1} 冠军青绿后解锁`
                  : ascInfo.summary}
              </div>
            </div>

            <button
              type="button"
              className="asc-arrow-btn"
              disabled={!canIncrease}
              onClick={() => onChangeAscension(selectedAscension + 1)}
              aria-label="提高难度"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}

        <div className="title-actions">
          {hasSavedRun && (
            <button
              type="button"
              className="btn btn-gold"
              style={{ padding: '12px 24px', fontSize: 15 }}
              onClick={onResume}
            >
              继续冒险 {savedRunSummary ? `(${savedRunSummary})` : ''}
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '12px 34px', fontSize: 15 }}
            disabled={isLocked || isStarterLocked}
            onClick={onStart}
          >
            {isStarterLocked
              ? selectedStarter === 'hooh'
                ? '集齐三圣兽祝福解锁凤王'
                : '通关超梦异变解锁超梦'
              : isLocked
                ? '难度未解锁'
                : selectedArceusMode
                  ? `携${activeLine.stages[0].name}进入试炼 Lv.${currentArceusLv}`
                  : selectedMewtwoMode
                    ? `携${activeLine.stages[0].name}进入超梦异变`
                    : `选择${activeLine.stages[0].name}出发`}{' '}
            {!isLocked && !isStarterLocked && <ArrowRight size={17} />}
          </button>
        </div>

        <div className="title-footer-links">
          <button
            type="button"
            className="subtle-link-btn"
            onClick={() => setChangelogOpen(true)}
          >
            <Bell size={13} /> 更新公告（{LATEST_CHANGELOG_VERSION}）
            {hasUnreadChangelog && <span className="new-dot-pill">NEW</span>}
          </button>
          <button
            type="button"
            className="subtle-link-btn"
            onClick={() => {
              setBackupMsg(null);
              setBackupOpen(true);
            }}
          >
            <Save size={13} /> 永久进度备份 / 恢复（版本更新不丢解锁）
          </button>
        </div>
      </div>

      {changelogOpen && (
        <div className="modal-backdrop" onClick={handleCloseChangelog}>
          <div
            className="modal-panel changelog-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <h3 style={{ margin: 0 }}>📢 宝可梦尖塔 · 更新公告</h3>
              <button
                type="button"
                className="btn btn-compact"
                onClick={handleCloseChangelog}
              >
                关闭
              </button>
            </div>

            <div className="changelog-list">
              {CHANGELOG_ENTRIES.map((entry) => (
                <section key={entry.version} className="changelog-card">
                  <div className="changelog-card-head">
                    <span className="changelog-ver">{entry.version}</span>
                    <strong>{entry.title}</strong>
                    {entry.tag && <span className="changelog-tag">{entry.tag}</span>}
                    <span className="changelog-date">{entry.date}</span>
                  </div>
                  <ul className="changelog-items">
                    {entry.items.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 14 }}>
              <button
                type="button"
                className="btn btn-primary"
                style={{ padding: '10px 30px' }}
                onClick={handleCloseChangelog}
              >
                知道了，进入游戏！
              </button>
            </div>
          </div>
        </div>
      )}

      {backupOpen && (
        <div className="modal-backdrop" onClick={() => setBackupOpen(false)}>
          <div
            className="modal-panel"
            style={{ maxWidth: 460 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
              }}
            >
              <h3 style={{ margin: 0 }}>💾 永久进度备份与恢复</h3>
              <button type="button" className="btn btn-compact" onClick={() => setBackupOpen(false)}>
                关闭
              </button>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.55 }}>
              已解锁难度、未来新解锁的精灵和通关记录会自动随版本平滑迁移，不会因更新丢失。换手机或清理浏览器前也可复制此备份码保存。
            </p>

            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                当前备份码（已解锁 Lv.{meta.maxUnlockedAscension} · 通关 {meta.totalWins} 次）
              </div>
              <textarea
                readOnly
                value={backupCode}
                rows={2}
                className="backup-textarea"
                onFocus={(e) => e.target.select()}
              />
              <button
                type="button"
                className="btn btn-secondary"
                style={{ marginTop: 6, width: '100%' }}
                onClick={handleCopyCode}
              >
                <Copy size={14} /> 一键复制备份码
              </button>
            </div>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                从备份码恢复（自动与当前进度合并，绝不回退）
              </div>
              <textarea
                value={importInput}
                onChange={(e) => setImportInput(e.target.value)}
                placeholder="在此粘贴 POKESPIRE:... 备份码"
                rows={2}
                className="backup-textarea"
              />
              <button
                type="button"
                className="btn btn-gold"
                style={{ marginTop: 6, width: '100%' }}
                onClick={handleRestore}
              >
                合并恢复永久进度
              </button>
            </div>

            {backupMsg && (
              <div
                style={{
                  marginTop: 10,
                  fontSize: 12,
                  color: backupMsg.startsWith('✅') ? '#86efac' : '#fca5a5',
                }}
              >
                {backupMsg}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
};

/* ==================== Reward Screen ==================== */
interface RewardScreenProps {
  run: RunState;
  onClaimGold: () => void;
  onPickCard: (defId: string) => void;
  onSkipCard: () => void;
  onClaimItem: () => void;
  onContinue: () => void;
}

export const RewardScreen: React.FC<RewardScreenProps> = ({
  run,
  onClaimGold,
  onPickCard,
  onSkipCard,
  onClaimItem,
  onContinue,
}) => {
  const reward = run.reward!;
  const willEvolve = reward.pendingEvolutionToStage !== undefined;
  const isFinalChampion = run.combat?.nodeType === 'boss_champion';
  const isSecretRed = run.combat?.nodeType === 'boss_red';
  const isMirror = run.combat?.nodeType === 'boss_mirror';
  const isMewtwoBoss = run.combat?.nodeType === 'boss_mewtwo';
  const isArceusBoss = run.combat?.nodeType === 'boss_arceus';

  return (
    <main className="panel-screen">
      <div className="surface-box" style={{ textAlign: 'center' }}>
        <h2 style={{ margin: '0 0 6px' }}>战斗胜利！领取战利品</h2>
        {reward.fullHealApplied ? (
          <div className="full-heal-banner">
            ✨ 击败天王级强敌！宝可梦生命与全部异常状态已完全恢复！
          </div>
        ) : reward.postBossHealRatio && reward.postBossHealRatio < 1 ? (
          <div className="full-heal-banner">
            ✨ 击败天王强敌！Lv.{run.ascension} 试炼规则下回复了 {Math.round(reward.postBossHealRatio * 100)}% 已损失生命（+{reward.postBossHealAmount ?? 0} HP）！
          </div>
        ) : null}

        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 12,
            marginTop: 14,
            flexWrap: 'wrap',
          }}
        >
          <button
            type="button"
            className="btn btn-gold"
            disabled={reward.goldClaimed}
            onClick={onClaimGold}
          >
            <Coins size={16} />
            {reward.goldClaimed ? `已领取 ${reward.gold} 金币` : `领取 ${reward.gold} 金币`}
          </button>

          {reward.itemReward && (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={reward.itemClaimed}
              onClick={onClaimItem}
            >
              <span>{reward.itemReward.icon}</span>
              <span>
                {reward.itemClaimed
                  ? `已装备「${reward.itemReward.name}」`
                  : `装备携带道具「${reward.itemReward.name}」`}
              </span>
            </button>
          )}
        </div>
        {reward.itemReward && (
          <p style={{ fontSize: 12, color: '#93c5fd', marginTop: 8 }}>
            {reward.itemReward.name}：{reward.itemReward.description}
            {!reward.itemClaimed && '（如不需要该道具，可不点击直接继续以跳过）'}
          </p>
        )}
      </div>

      {!isSecretRed && !isFinalChampion && !isMirror && !isMewtwoBoss && !isArceusBoss && (
        <div className="surface-box">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 14,
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <h3 style={{ margin: 0 }}>
              {reward.cardClaimed ? '已完成本次选牌' : '选择 1 张技能牌加入牌组'}
            </h3>
            {!reward.cardClaimed && (
              <button type="button" className="btn" onClick={onSkipCard}>
                跳过选牌
              </button>
            )}
          </div>

          {!reward.cardClaimed ? (
            <div className="cards-grid">
              {reward.cardChoices.map((def) => (
                <CardView
                  key={def.id}
                  card={createCardInstance(def.id)}
                  playable
                  canAfford
                  onClick={() => onPickCard(def.id)}
                />
              ))}
            </div>
          ) : (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '16px 0' }}>
              已处理卡牌奖励，可以继续前进了。
            </div>
          )}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <button
          type="button"
          className="btn btn-primary"
          style={{ padding: '13px 32px', fontSize: 16 }}
          onClick={onContinue}
        >
          {isArceusBoss ? (
            <>
              <Crown size={18} /> 征服创世神 · 结算试炼 Lv.{run.arceusTrialLevel ?? 1}！
            </>
          ) : isMewtwoBoss ? (
            <>
              <Crown size={18} /> 粉碎精神支配 · 解锁超梦！
            </>
          ) : !willEvolve && reward.enterArceusDialogue ? (
            <>
              <Sparkles size={18} /> 步入初始之间 · 迎战阿尔宙斯！
            </>
          ) : isMirror ? (
            <>
              <Sparkles size={18} /> 镜像粉碎 · 走向超梦...
            </>
          ) : isFinalChampion && reward.enterMewtwoDialogue ? (
            <>
              <Sparkles size={18} /> 一股强大的精神波动降临...
            </>
          ) : isSecretRed ? (
            <>
              <Crown size={18} /> 登顶白银山 · 传奇结算
            </>
          ) : isFinalChampion && reward.unlockRedChallenge ? (
            <>
              <Flame size={18} /> 感受到白银山的强烈视线...
            </>
          ) : isFinalChampion ? (
            <>
              <Trophy size={18} /> 进入殿堂结算
            </>
          ) : willEvolve ? (
            <>
              <Sparkles size={18} /> 触发进化蜕变！
            </>
          ) : (
            <>
              继续前进 <ArrowRight size={17} />
            </>
          )}
        </button>
      </div>
    </main>
  );
};

/* ==================== Treasure Screen ==================== */
interface TreasureScreenProps {
  run: RunState;
  onClaimTreasure: (itemId?: string) => void;
  onClaimBonusCard: () => void;
}

export const TreasureScreen: React.FC<TreasureScreenProps> = ({
  run,
  onClaimTreasure,
  onClaimBonusCard,
}) => {
  const treasure = run.treasure!;

  return (
    <main className="panel-screen">
      <div
        className="surface-box"
        style={{
          textAlign: 'center',
          borderColor: 'rgba(250, 204, 21, 0.5)',
          boxShadow: '0 0 30px rgba(250, 204, 21, 0.14)',
        }}
      >
        <Gift size={42} color="#fbbf24" style={{ marginBottom: 8 }} />
        <h2 style={{ margin: '0 0 6px' }}>神秘宝箱</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 14 }}>
          打开宝箱立刻获得 <strong style={{ color: '#facc15' }}>{treasure.gold} 金币</strong>
          {treasure.itemChoices.length > 0 ? '，并从以下携带道具中任选 1 件装备！' : '！'}
        </p>

        {treasure.bonusCard && (
          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={treasure.bonusCardClaimed}
              onClick={onClaimBonusCard}
            >
              <span>{treasure.bonusCard.icon ?? '🫐'}</span>
              <span>
                {treasure.bonusCardClaimed
                  ? `已领取免费补给牌「${treasure.bonusCard.name}」`
                  : `免费附赠补给牌「${treasure.bonusCard.name}」（点击加入牌组）`}
              </span>
            </button>
            <div style={{ fontSize: 12, color: '#93c5fd', marginTop: 6 }}>
              {treasure.bonusCard.description(false)}
            </div>
          </div>
        )}
      </div>

      {treasure.itemChoices.length > 0 ? (
        <>
          <div className="center-choices">
            {treasure.itemChoices.map((item) => (
              <div key={item.id} className="center-choice-card">
                <div style={{ fontSize: 38 }}>{item.icon}</div>
                <h3 style={{ margin: 0 }}>{item.name}</h3>
                <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13 }}>
                  {item.description}
                </p>
                <button
                  type="button"
                  className="btn btn-gold"
                  onClick={() => onClaimTreasure(item.id)}
                >
                  拿走金币并装备
                </button>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <button
              type="button"
              className="btn"
              onClick={() => onClaimTreasure(undefined)}
            >
              跳过道具，只拿 {treasure.gold} 金币离开
            </button>
          </div>
        </>
      ) : (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button
            type="button"
            className="btn btn-gold"
            onClick={() => onClaimTreasure(undefined)}
          >
            领取 {treasure.gold} 金币并返回地图
          </button>
        </div>
      )}
    </main>
  );
};

/* ==================== Random Event Screen ==================== */
interface EventScreenProps {
  run: RunState;
  onChoose: (choiceId: string) => void;
  onPickCard: (cardUid: string) => void;
  onCancelPick: () => void;
  onLeave: () => void;
}

export const EventScreen: React.FC<EventScreenProps> = ({
  run,
  onChoose,
  onPickCard,
  onCancelPick,
  onLeave,
}) => {
  const active = run.activeEvent!;
  const def = getEventDef(active.defId);

  const modalCards =
    active.pickingCardMode === 'upgrade'
      ? run.deck.filter((c) => !c.upgraded)
      : run.deck;

  return (
    <main className="panel-screen">
      <div className="surface-box" style={{ textAlign: 'center' }}>
        {def.spriteDexId ? (
          <div style={{ marginBottom: 6 }}>
            <PokemonSprite dexId={def.spriteDexId} name={def.title} size={112} />
          </div>
        ) : (
          <div style={{ fontSize: 44, marginBottom: 6 }}>{def.icon}</div>
        )}
        <h2 style={{ margin: '0 0 10px' }}>{def.title}</h2>
        <p
          style={{
            margin: '0 auto',
            maxWidth: 620,
            color: '#cbd5e1',
            fontSize: 14,
            lineHeight: 1.7,
          }}
        >
          {active.resolvedText ?? def.description}
        </p>
      </div>

      {!active.resolvedText ? (
        <div className="event-choice-list">
          {def.choices.map((ch) => {
            const lackGold = ch.requiresGold !== undefined && run.gold < ch.requiresGold;
            const lackDeck = ch.requiresRemovableDeck && run.deck.length <= 5;
            const disabled = lackGold || lackDeck;

            return (
              <button
                key={ch.id}
                type="button"
                className="event-choice-btn"
                disabled={disabled}
                onClick={() => onChoose(ch.id)}
              >
                <div style={{ fontWeight: 800, fontSize: 15 }}>{ch.label}</div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                  {ch.detail}
                  {lackGold ? '（金币不足）' : lackDeck ? '（牌组数量已达下限）' : ''}
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '12px 30px', fontSize: 15 }}
            onClick={onLeave}
          >
            继续前进 <ArrowRight size={16} />
          </button>
        </div>
      )}

      {active.pickingCardMode && (
        <DeckModal
          title={
            active.pickingCardMode === 'upgrade'
              ? '选择 1 张牌升级为「+」'
              : active.pickingCardMode === 'remove'
                ? '选择 1 张牌永久忘却'
                : '选择 1 张牌重塑为稀有牌'
          }
          cards={modalCards}
          onSelectCard={(card) => onPickCard(card.uid)}
          onClose={onCancelPick}
        />
      )}
    </main>
  );
};

/* ==================== Evolution Screen (Supports Branching Mega X/Y!) ==================== */
interface EvolutionScreenProps {
  run: RunState;
  onConfirmEvolution: (chosenCardDefId?: string, chosenBranchStage?: number) => void;
}

export const EvolutionScreen: React.FC<EvolutionScreenProps> = ({
  run,
  onConfirmEvolution,
}) => {
  const branchStages = run.reward?.pendingBranchStages;
  const defaultTargetIdx = run.reward?.pendingEvolutionToStage ?? run.stageIndex + 1;
  const [selectedBranchIdx, setSelectedBranchIdx] = useState<number>(defaultTargetIdx);
  const targetStageIdx = branchStages && branchStages.length > 0 ? selectedBranchIdx : defaultTargetIdx;
  const fromStage = getPokemonStage(run.pokemonLineId, run.stageIndex);
  const toStage = getPokemonStage(run.pokemonLineId, targetStageIdx);
  const choices = run.reward?.evolutionCardChoices ?? [];

  return (
    <main className="panel-screen">
      <div
        className="surface-box"
        style={{
          textAlign: 'center',
          borderColor: 'rgba(255, 107, 53, 0.55)',
          boxShadow: '0 0 36px rgba(255, 107, 53, 0.2)',
        }}
      >
        <div
          className="title-badge"
          style={
            toStage.isTerastal
              ? toStage.terastalType === 'fairy'
                ? { borderColor: '#f472b6', color: '#fbcfe8', background: 'rgba(244, 114, 182, 0.2)' }
                : { borderColor: '#34d399', color: '#a7f3d0', background: 'rgba(16, 185, 129, 0.2)' }
              : undefined
          }
        >
          <Sparkles size={14} />{' '}
          {branchStages
            ? '分支 MEGA 觉醒进化 · 二选一！'
            : toStage.isTerastal
              ? '💎 太晶化觉醒！'
              : targetStageIdx === 3
                ? 'MEGA 觉醒进化！'
                : '进化时刻！'}
        </div>
        <h2 style={{ margin: '0 0 6px', fontSize: 26 }}>
          {toStage.isTerastal
            ? `${fromStage.name} 太晶化觉醒为 ${toStage.name}！`
            : `${fromStage.name} 进化为 ${toStage.name}！`}
        </h2>

        {branchStages && branchStages.length >= 2 && (
          <div className="branch-evo-grid">
            {branchStages.map((stIdx) => {
              const st = getPokemonStage(run.pokemonLineId, stIdx);
              const active = targetStageIdx === stIdx;
              return (
                <button
                  key={stIdx}
                  type="button"
                  className={`branch-evo-card ${active ? 'active' : ''}`}
                  onClick={() => setSelectedBranchIdx(stIdx)}
                >
                  <PokemonSprite dexId={st.dexId} name={st.name} size={92} />
                  <div style={{ fontWeight: 800, fontSize: 15, color: '#f5d0fe' }}>{st.name}</div>
                  <div style={{ fontSize: 11, color: '#cbd5e1' }}>最大生命 +{st.hpGain}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                    【{st.abilityName}】{st.abilityDesc}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="evo-hero">
          <div>
            <PokemonSprite
              dexId={fromStage.dexId}
              name={fromStage.name}
              size={110}
              isTerastal={fromStage.isTerastal}
              terastalType={fromStage.terastalType}
            />
            <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>{fromStage.name}</div>
          </div>
          <ArrowRight
            size={30}
            color={
              toStage.isTerastal
                ? toStage.terastalType === 'fairy'
                  ? '#f472b6'
                  : '#34d399'
                : '#fb923c'
            }
          />
          <div>
            <PokemonSprite
              dexId={toStage.dexId}
              name={toStage.name}
              size={148}
              isTerastal={toStage.isTerastal}
              terastalType={toStage.terastalType}
            />
            <div
              style={{
                fontSize: 16,
                fontWeight: 800,
                color: toStage.isTerastal
                  ? toStage.terastalType === 'fairy'
                    ? '#fbcfe8'
                    : '#6ee7b7'
                  : '#fdba74',
              }}
            >
              {toStage.name}
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'inline-flex',
            flexDirection: 'column',
            gap: 4,
            padding: '12px 18px',
            borderRadius: 14,
            background: 'rgba(255, 107, 53, 0.12)',
            border: '1px solid rgba(255, 107, 53, 0.35)',
            fontSize: 13,
          }}
        >
          <strong>
            {getAscensionInfo(run.ascension).bossHealMissingRatio >= 1
              ? `最大生命 +${toStage.hpGain}，并全额回满生命值进入下一区域！`
              : `最大生命 +${toStage.hpGain}（同步提升当前生命 +${toStage.hpGain}），进入下一区域！`}
          </strong>
          <span>
            特性升级为【{toStage.abilityName}】：{toStage.abilityDesc}
          </span>
        </div>
      </div>

      <div className="surface-box">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <h3 style={{ margin: 0 }}>选择 1 张高阶技能牌，开启下一区域！</h3>
          <button
            type="button"
            className="btn"
            onClick={() => onConfirmEvolution(undefined, targetStageIdx)}
          >
            {toStage.isTerastal
              ? `跳过选牌直接太晶化为 ${toStage.name}`
              : `跳过选牌直接进化为 ${toStage.name}`}
          </button>
        </div>

        <div className="cards-grid">
          {choices.map((def) => (
            <CardView
              key={def.id}
              card={createCardInstance(def.id)}
              playable
              canAfford
              onClick={() => onConfirmEvolution(def.id, targetStageIdx)}
            />
          ))}
        </div>
      </div>
    </main>
  );
};

/* ==================== Trial of Arceus: Creation Blessing Screen ==================== */
interface ArceusBlessingScreenProps {
  run: RunState;
  onChooseBlessing: (blessingId: CreationBlessingId) => void;
}

export const ArceusBlessingScreen: React.FC<ArceusBlessingScreenProps> = ({
  run,
  onChooseBlessing,
}) => {
  const trialLv = run.arceusTrialLevel ?? 1;
  const choiceIds = run.arceusBlessingChoices ?? ['relic_gold', 'forge_uncommon', 'rare_hp'];
  const choices = choiceIds
    .map((id) => CREATION_BLESSINGS.find((b) => b.id === id))
    .filter((b): b is (typeof CREATION_BLESSINGS)[number] => Boolean(b));
  const activeBeasts = run.activeBeastBlessings ?? [];

  return (
    <main className="panel-screen">
      <div
        className="surface-box"
        style={{
          textAlign: 'center',
          borderColor: 'rgba(250, 204, 21, 0.55)',
          boxShadow: '0 0 42px rgba(250, 204, 21, 0.18)',
          padding: '28px 20px',
        }}
      >
        <div className="title-badge" style={{ borderColor: '#facc15', color: '#fef08a' }}>
          ✨ 阿尔宙斯的试炼 · 试炼 Lv.{trialLv}
        </div>
        <div style={{ margin: '10px 0' }}>
          <PokemonSprite dexId={493} name="阿尔宙斯" size={132} />
        </div>
        <h2 style={{ margin: '6px 0 8px', fontSize: 25 }}>初始之间 · 选择一项创世赐福</h2>
        <p style={{ margin: '0 auto 14px', maxWidth: 560, color: '#cbd5e1', fontSize: 14 }}>
          “超越时空与反转的三位守护者，再来直面吾之千臂与石板吧。”
        </p>

        {activeBeasts.length > 0 && (
          <div
            className="full-heal-banner"
            style={{
              marginBottom: 18,
              borderColor: '#facc15',
              color: '#fef08a',
              background: 'rgba(250, 204, 21, 0.14)',
            }}
          >
            🌟 已激活三圣兽永久祝福：
            {activeBeasts
              .map((b) => `${BEAST_BLESSING_INFO[b].icon}${BEAST_BLESSING_INFO[b].name}【${BEAST_BLESSING_INFO[b].blessingTitle}】`)
              .join(' · ')}
          </div>
        )}

        <div className="blessing-grid">
          {choices.map((blessing) => (
            <button
              key={blessing.id}
              type="button"
              className="blessing-card"
              onClick={() => onChooseBlessing(blessing.id)}
            >
              <div style={{ fontSize: 34, marginBottom: 6 }}>{blessing.icon}</div>
              <div style={{ fontWeight: 800, fontSize: 16, color: '#fef08a', marginBottom: 6 }}>
                {blessing.title}
              </div>
              <div style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.55 }}>
                {blessing.desc}
              </div>
            </button>
          ))}
        </div>
      </div>
    </main>
  );
};

/* ==================== Trial of Arceus: Hall of Origin Dialogue Screen ==================== */
interface ArceusDialogueScreenProps {
  run: RunState;
  onProceed: () => void;
}

export const ArceusDialogueScreen: React.FC<ArceusDialogueScreenProps> = ({ run, onProceed }) => {
  const trialLv = run.arceusTrialLevel ?? 1;
  const hpMult = Math.round(Math.pow(1.08, trialLv - 1) * 100);
  const dmgMult = Math.round(Math.pow(1.05, trialLv - 1) * 100);
  const arceusHp = Math.round(360 * Math.pow(1.08, trialLv - 1));

  return (
    <main className="panel-screen">
      <div
        className="surface-box"
        style={{
          textAlign: 'center',
          borderColor: 'rgba(250, 204, 21, 0.65)',
          boxShadow: '0 0 50px rgba(250, 204, 21, 0.24)',
          padding: '32px 22px',
        }}
      >
        <div className="title-badge" style={{ borderColor: '#facc15', color: '#fef08a' }}>
          ✨ 初始之间 · 试炼 Lv.{trialLv}
        </div>

        <div style={{ margin: '12px 0 18px' }}>
          <PokemonSprite dexId={493} name="创世神 · 阿尔宙斯" size={160} />
        </div>

        <div className="dialogue-box" style={{ borderColor: 'rgba(250, 204, 21, 0.5)' }}>
          <div className="dialogue-speaker" style={{ color: '#fde047' }}>
            创世神 · 阿尔宙斯
          </div>
          <p className="dialogue-text">
            “帝牙卢卡、帕路奇亚与骑拉帝纳皆已认可了你的羁绊……现在，承受多属性石板与制裁光砾的试炼吧！”
          </p>
        </div>

        <div
          className="full-heal-banner"
          style={{
            marginTop: 14,
            borderColor: '#4ade80',
            color: '#dcfce7',
            background: 'rgba(20, 83, 45, 0.35)',
          }}
        >
          ✨ 创世圣光治愈了你的宝可梦：生命值已全额恢复至 100%（{run.maxHp}/{run.maxHp}）！
        </div>

        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 10 }}>
          本阶阿尔宙斯面板：<strong>{arceusHp} HP</strong>（{hpMult}%） · 招式伤害{' '}
          <strong>{dmgMult}%</strong> · 每 2 回合切换石板（火球 / 钢翠 / 雷冰 / 妖超）
        </div>

        <div className="title-actions" style={{ marginTop: 22 }}>
          <button
            type="button"
            className="btn btn-gold"
            style={{ padding: '13px 36px', fontSize: 16 }}
            onClick={onProceed}
          >
            <Swords size={18} /> 迎战创世神 · 阿尔宙斯（试炼 Lv.{trialLv}）！
          </button>
        </div>
      </div>
    </main>
  );
};

/* ==================== Mewtwo Anomaly Story Dialogue Screen ==================== */
interface MewtwoDialogueScreenProps {
  phase: 'before_mirror' | 'before_mewtwo';
  run: RunState;
  onProceed: () => void;
}

export const MewtwoDialogueScreen: React.FC<MewtwoDialogueScreenProps> = ({
  phase,
  run,
  onProceed,
}) => {
  const [step, setStep] = useState(0);
  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);

  const isBeforeMirror = phase === 'before_mirror';

  return (
    <main className="panel-screen">
      <div
        className="surface-box"
        style={{
          textAlign: 'center',
          borderColor: 'rgba(232, 121, 249, 0.65)',
          boxShadow: '0 0 46px rgba(192, 38, 211, 0.25)',
          padding: '32px 22px',
        }}
      >
        <div className="title-badge" style={{ borderColor: '#e879f9', color: '#f5d0fe' }}>
          🧬 超梦异变 · 心智殿堂
        </div>

        <div style={{ margin: '10px 0 18px', display: 'flex', justifyContent: 'center', gap: 24, alignItems: 'center', flexWrap: 'wrap' }}>
          <PokemonSprite dexId={150} name="超梦" size={146} />
          {isBeforeMirror && step >= 1 && (
            <div className="mirror-enemy-sprite" style={{ display: 'inline-block' }}>
              <PokemonSprite
                dexId={stage.dexId}
                name={`镜像 · ${stage.name}`}
                size={126}
                isTerastal={stage.isTerastal}
                terastalType={stage.terastalType}
              />
            </div>
          )}
        </div>

        <div className="dialogue-box">
          <div className="dialogue-speaker">超梦</div>
          <p className="dialogue-text">
            {isBeforeMirror
              ? step === 0
                ? '“...你竟然能做到这一步”'
                : '“那你会怎么对付你自己呢”'
              : '“别让我失望”'}
          </p>
        </div>

        {!isBeforeMirror && (() => {
          const healAmt = Math.round(Math.max(0, run.maxHp - run.hp) * 0.6);
          const afterHp = Math.min(run.maxHp, run.hp + healAmt);
          return (
            <div
              className="full-heal-banner"
              style={{
                marginTop: 14,
                borderColor: '#e879f9',
                color: '#f5d0fe',
                background: 'rgba(192, 38, 211, 0.2)',
              }}
            >
              ✨ 超梦用念力治愈了你的精灵：回复 60% 已损失生命（+{healAmt} HP → {afterHp}/{run.maxHp}）！
            </div>
          );
        })()}

        <div className="title-actions" style={{ marginTop: 22 }}>
          {isBeforeMirror && step === 0 ? (
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '13px 34px', fontSize: 16 }}
              onClick={() => setStep(1)}
            >
              继续 <ArrowRight size={17} />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '13px 34px', fontSize: 16 }}
              onClick={onProceed}
            >
              <Swords size={18} />{' '}
              {isBeforeMirror ? `迎战自身镜像（镜像 · ${stage.name}）！` : '迎战超梦！'}
            </button>
          )}
        </div>
      </div>
    </main>
  );
};

/* ==================== Secret Boss Red Invitation (Lv.5) ==================== */
interface RedInviteScreenProps {
  onFightRed: () => void;
  onFinishVictory: () => void;
}

export const RedInviteScreen: React.FC<RedInviteScreenProps> = ({
  onFightRed,
  onFinishVictory,
}) => {
  return (
    <main className="panel-screen">
      <div
        className="surface-box"
        style={{
          textAlign: 'center',
          borderColor: 'rgba(239, 68, 68, 0.65)',
          boxShadow: '0 0 42px rgba(239, 68, 68, 0.2)',
          padding: '32px 20px',
        }}
      >
        <div className="title-badge" style={{ borderColor: '#ef4444', color: '#fca5a5' }}>
          <Crown size={14} /> 白银山之巅 · 隐藏终极挑战
        </div>
        <h2 style={{ margin: '8px 0', fontSize: 28 }}>传奇训练家 · 赤红 现身了！</h2>
        <p style={{ color: '#cbd5e1', fontSize: 15, margin: '8px auto 16px', maxWidth: 520 }}>
          “......！”
          <br />
          在最高难度 Lv.5 击败青绿后，沉默的传奇训练家从风雪中走来，向你的完全体牌组发起终极 3 只车轮决战（皮卡丘 → 卡比兽 → 妙蛙花）。
        </p>
        <div className="full-heal-banner" style={{ marginBottom: 14 }}>
          ✨ 迎战赤红前，你的生命值与全部状态已完全恢复至最佳！
        </div>

        <div className="evo-hero" style={{ gap: 18 }}>
          <PokemonSprite dexId={25} name="皮卡丘" size={96} />
          <PokemonSprite dexId={143} name="卡比兽" size={118} />
          <PokemonSprite dexId={3} name="妙蛙花" size={112} />
        </div>

        <div className="title-actions" style={{ marginTop: 22 }}>
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '13px 30px', fontSize: 16 }}
            onClick={onFightRed}
          >
            <Swords size={18} /> 满血迎战赤红！
          </button>
          <button type="button" className="btn" onClick={onFinishVictory}>
            见好就收 · 直接结算冠军
          </button>
        </div>
      </div>
    </main>
  );
};

/* ==================== Pokémon Center Screen ==================== */
interface CenterScreenProps {
  run: RunState;
  onRest: () => void;
  onUpgradeCard: (cardUid: string) => void;
}

export const CenterScreen: React.FC<CenterScreenProps> = ({
  run,
  onRest,
  onUpgradeCard,
}) => {
  const [pickingUpgrade, setPickingUpgrade] = useState(false);
  const asc = getAscensionInfo(run.ascension);
  const healPct = Math.round(asc.centerHealRatio * 100);
  const healAmt = Math.round(run.maxHp * asc.centerHealRatio);
  const upgradeableCards = run.deck.filter((c) => !c.upgraded);

  return (
    <main className="panel-screen">
      <div className="surface-box" style={{ textAlign: 'center' }}>
        <h2 style={{ margin: '0 0 6px' }}>🏥 宝可梦中心</h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 14 }}>
          乔伊小姐向你微笑致意。选择恢复体力，或特训升级 1 张招式牌。
        </p>
      </div>

      <div className="center-choices">
        <div className="center-choice-card">
          <HeartPulse size={38} color="#4ade80" />
          <h3 style={{ margin: 0 }}>体力恢复</h3>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13 }}>
            回复 {healPct}% 最大生命值（+{healAmt} HP）。当前：{run.hp}/{run.maxHp}
          </p>
          <button type="button" className="btn btn-primary" onClick={onRest}>
            休息回复
          </button>
        </div>

        <div className="center-choice-card">
          <Sparkles size={38} color="#facc15" />
          <h3 style={{ margin: 0 }}>招式特训（升级 +）</h3>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13 }}>
            选择牌组中 1 张未升级的技能牌，强化其数值或降低费用。
          </p>
          <button
            type="button"
            className="btn btn-gold"
            disabled={upgradeableCards.length === 0}
            onClick={() => setPickingUpgrade(true)}
          >
            {upgradeableCards.length === 0 ? '所有卡牌已满级' : '选择卡牌升级'}
          </button>
        </div>
      </div>

      {pickingUpgrade && (
        <DeckModal
          title="选择 1 张牌进行强化升级"
          subtitle="点击卡牌立刻升级为「+」强化版并返回地图"
          cards={upgradeableCards}
          onSelectCard={(card: CardInstance) => {
            setPickingUpgrade(false);
            onUpgradeCard(card.uid);
          }}
          onClose={() => setPickingUpgrade(false)}
        />
      )}
    </main>
  );
};

/* ==================== Poké Mart (Shop) Screen ==================== */
interface ShopScreenProps {
  run: RunState;
  onBuyCard: (index: number) => void;
  onBuyConsumable: (index: number) => void;
  onBuyItem: (index: number) => void;
  onRemoveCard: (cardUid: string) => void;
  onLeave: () => void;
}

export const ShopScreen: React.FC<ShopScreenProps> = ({
  run,
  onBuyCard,
  onBuyConsumable,
  onBuyItem,
  onRemoveCard,
  onLeave,
}) => {
  const shop = run.shop!;
  const [pickingRemove, setPickingRemove] = useState(false);

  return (
    <main className="panel-screen">
      <div
        className="surface-box"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h2 style={{ margin: '0 0 4px' }}>🏪 友好商店 & 忘光老爷爷</h2>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13 }}>
            当前金币：<strong style={{ color: '#facc15' }}>{run.gold}</strong> · 精简基础牌能让核心流派抽得更稳！
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onLeave}>
          离开商店 <ArrowRight size={16} />
        </button>
      </div>

      <div className="surface-box">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 14,
          }}
        >
          <h3 style={{ margin: 0 }}>技能招式区</h3>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            固定刷新：2 普通（白）+ 1 罕见（蓝）+ 1 稀有（金）+ 1 通用技能牌
          </span>
        </div>
        <div className="cards-grid">
          {shop.cards.map((entry, idx) => (
            <div key={`${entry.def.id}_${idx}`} style={{ opacity: entry.sold ? 0.35 : 1 }}>
              <CardView
                card={createCardInstance(entry.def.id)}
                playable={!entry.sold}
                canAfford={!entry.sold && run.gold >= entry.price}
                priceTag={entry.sold ? undefined : entry.price}
                onClick={
                  !entry.sold && run.gold >= entry.price ? () => onBuyCard(idx) : undefined
                }
              />
              {entry.sold && (
                <div style={{ textAlign: 'center', fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                  已售罄
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {shop.consumables && shop.consumables.length > 0 && (
        <div className="surface-box">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 14,
            }}
          >
            <h3 style={{ margin: 0 }}>🫐 树果与伤药补给</h3>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              0费一次性消耗卡 · 廉价实用，每场战斗用完下场恢复可用
            </span>
          </div>
          <div className="cards-grid">
            {shop.consumables.map((entry, idx) => (
              <div key={`${entry.def.id}_cons_${idx}`} style={{ opacity: entry.sold ? 0.35 : 1 }}>
                <CardView
                  card={createCardInstance(entry.def.id)}
                  playable={!entry.sold}
                  canAfford={!entry.sold && run.gold >= entry.price}
                  priceTag={entry.sold ? undefined : entry.price}
                  onClick={
                    !entry.sold && run.gold >= entry.price
                      ? () => onBuyConsumable(idx)
                      : undefined
                  }
                />
                {entry.sold && (
                  <div style={{ textAlign: 'center', fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                    已售罄
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="surface-box">
        <h3 style={{ margin: '0 0 14px' }}>携带道具 & 遗忘服务</h3>
        <div className="shop-item-row">
          {shop.items.map((entry, idx) => (
            <div key={entry.def.id} className="shop-item-card">
              <div>
                <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 4 }}>
                  {entry.def.icon} {entry.def.name}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  {entry.def.description}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-gold"
                disabled={entry.sold || run.gold < entry.price}
                onClick={() => onBuyItem(idx)}
              >
                {entry.sold ? '已购买' : `购买 (${entry.price} 金币)`}
              </button>
            </div>
          ))}

          <div className="shop-item-card" style={{ borderColor: 'rgba(248, 113, 113, 0.35)' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 4 }}>
                🧹 忘光老爷爷（删牌）
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                永久移除牌组中的 1 张牌（每店限 1 次，本局每删 1 次后续价格 +25 金币）。
              </div>
            </div>
            <button
              type="button"
              className="btn"
              disabled={shop.removedCard || run.gold < shop.removePrice || run.deck.length <= 5}
              onClick={() => setPickingRemove(true)}
            >
              <Trash2 size={14} />
              {shop.removedCard
                ? '已使用过遗忘服务'
                : `移除 1 张牌 (${shop.removePrice} 金币)`}
            </button>
          </div>
        </div>
      </div>

      {pickingRemove && (
        <DeckModal
          title="选择 1 张牌永久移除"
          subtitle={`将消耗 ${shop.removePrice} 金币`}
          cards={run.deck}
          onSelectCard={(card) => {
            setPickingRemove(false);
            onRemoveCard(card.uid);
          }}
          onClose={() => setPickingRemove(false)}
        />
      )}
    </main>
  );
};

/* ==================== Victory / Defeat Screen ==================== */
interface EndScreenProps {
  run: RunState;
  won: boolean;
  unlockedNextAscension: number | null;
  onBackToTitle: () => void;
  onStartNextAscension?: (level: number) => void;
}

export const EndScreen: React.FC<EndScreenProps> = ({
  run,
  won,
  unlockedNextAscension,
  onBackToTitle,
  onStartNextAscension,
}) => {
  const stage = getPokemonStage(run.pokemonLineId, run.stageIndex);

  return (
    <main className="panel-screen">
      <div
        className="surface-box"
        style={{
          textAlign: 'center',
          borderColor: won ? 'rgba(250, 204, 21, 0.55)' : 'rgba(239, 68, 68, 0.45)',
        }}
      >
        <div className="title-badge">
          {won ? <Trophy size={14} /> : <Flame size={14} />}
          {run.defeatedArceus
            ? `✨ 征服创世神 · 试炼 Lv.${run.arceusTrialLevel ?? 1} 突破！`
            : run.defeatedMewtwo
              ? '🧬 粉碎超梦支配 · 终极传奇！'
              : run.defeatedRed
                ? '白银山传奇制霸！'
                : won
                  ? `关都联盟冠军 · Lv.${run.ascension} 通关`
                  : run.arceusMode
                    ? `止步创世试炼 Lv.${run.arceusTrialLevel ?? 1} · Act ${run.act}`
                    : `止步第 ${run.act} 区域 · F${run.currentFloor}`}
        </div>
        <h2 style={{ margin: '0 0 10px', fontSize: 28 }}>
          {run.defeatedArceus
            ? `${stage.name} 击破了创世神 · 阿尔宙斯（试炼 Lv.${run.arceusTrialLevel ?? 1}）！`
            : run.defeatedMewtwo
              ? `${stage.name} 突破镜像并击败了 Mega 超梦 Y，解放了关都联盟！`
              : run.defeatedRed
                ? `${stage.name} 击败了传奇赤红，加冕无上巅峰！`
                : won
                  ? `${stage.name} 登上关都联盟冠军殿堂！`
                  : `${stage.name} 倒在了挑战途中`}
        </h2>

        {run.defeatedArceus && (
          <div
            className="full-heal-banner"
            style={{
              marginBottom: 14,
              borderColor: '#facc15',
              color: '#fef08a',
              background: 'rgba(250, 204, 21, 0.16)',
            }}
          >
            ✨ 下一次试炼已自动晋升至 <strong>试炼 Lv.{(run.arceusTrialLevel ?? 1) + 1}</strong>（阿尔宙斯血量 +8%、攻击 +5%），且已记入【{stage.name}】的最高冲层纪录！
          </div>
        )}

        {run.defeatedMewtwo && (
          <div
            className="full-heal-banner"
            style={{ marginBottom: 14, borderColor: '#e879f9', color: '#f5d0fe', background: 'rgba(192, 38, 211, 0.2)' }}
          >
            🧬 已永久解锁全新传说可选角色：<strong>超梦（支持 Mega X / Mega Y 分支进化）</strong>！
          </div>
        )}

        {unlockedNextAscension !== null && (
          <div className="full-heal-banner" style={{ marginBottom: 14 }}>
            🔓 已解锁全新进阶难度：<strong>Lv.{unlockedNextAscension}</strong>！
          </div>
        )}

        <div style={{ margin: '12px 0' }}>
          <PokemonSprite dexId={stage.dexId} name={stage.name} size={144} />
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 16,
            flexWrap: 'wrap',
            margin: '16px 0 22px',
            fontSize: 14,
          }}
        >
          <span>难度：Lv.{run.ascension}</span>
          <span>击败宝可梦：{run.stats.enemiesDefeated}</span>
          <span>击破精英：{run.stats.elitesDefeated}</span>
          <span>最终牌组：{run.deck.length} 张</span>
        </div>

        {run.items.length > 0 && (
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
              收集到的携带道具（{run.items.length}）
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
              {run.items.map((id) => {
                const it = getHeldItem(id);
                return (
                  <span key={id} className="item-chip" title={it.description}>
                    {it.icon} {it.name}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        <div className="title-actions">
          {unlockedNextAscension !== null && onStartNextAscension && (
            <button
              type="button"
              className="btn btn-gold"
              style={{ padding: '12px 26px', fontSize: 15 }}
              onClick={() => onStartNextAscension(unlockedNextAscension)}
            >
              直接挑战 Lv.{unlockedNextAscension} <ArrowRight size={16} />
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '12px 28px', fontSize: 15 }}
            onClick={onBackToTitle}
          >
            返回标题界面
          </button>
        </div>
      </div>

      <div className="surface-box">
        <h3 style={{ margin: '0 0 14px' }}>最终成型牌组（{run.deck.length} 张）</h3>
        <div className="cards-grid">
          {run.deck.map((card) => (
            <CardView key={card.uid} card={card} playable={false} canAfford />
          ))}
        </div>
      </div>
    </main>
  );
};
