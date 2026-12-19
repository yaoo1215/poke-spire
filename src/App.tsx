import React, { useCallback, useEffect, useState } from 'react';
import { CombatScreen } from './components/CombatScreen';
import { DeckModal } from './components/DeckModal';
import { MapScreen } from './components/MapScreen';
import {
  ArceusBlessingScreen,
  ArceusDialogueScreen,
  CenterScreen,
  EndScreen,
  EventScreen,
  EvolutionScreen,
  MewtwoDialogueScreen,
  RedInviteScreen,
  RewardScreen,
  ShopScreen,
  TitleScreen,
  TreasureScreen,
} from './components/MetaScreens';
import { TopHud } from './components/TopHud';
import { getAscensionInfo, MAX_ASCENSION } from './data/ascension';
import { getPokemonStage } from './data/pokemon';
import {
  endPlayerTurn,
  playCardInCombat,
  resolveRetainAndEndTurn,
  resolveScryInCombat,
} from './engine/combatEngine';
import {
  applyCreationBlessing,
  applyEvolution,
  createCardInstance,
  createNewRun,
  enterMapNode,
  generateCombatReward,
  resolveEventCardPick,
  resolveEventChoice,
  startArceusFinalBattle,
  startMewtwoFinalBattle,
  startMirrorBattle,
  startSecretRedBattle,
  transitionToNextAct,
} from './engine/runEngine';
import {
  DEFAULT_BEAST_AFFINITY,
  importMetaBackupCode,
  loadMeta,
  loadSavedRun,
  RUN_SAVE_KEY,
  saveMeta,
} from './engine/storage';
import { BeastId, CreationBlessingId, MetaProgress, RunState } from './types/game';

export const App: React.FC = () => {
  const [meta, setMeta] = useState<MetaProgress>(() => loadMeta());
  const [selectedStarter, setSelectedStarter] = useState<string>('charmander');
  const [selectedAscension, setSelectedAscension] = useState<number>(
    () => loadMeta().maxUnlockedAscension
  );
  const [selectedMewtwoMode, setSelectedMewtwoMode] = useState<boolean>(false);
  const [selectedArceusMode, setSelectedArceusMode] = useState<boolean>(false);
  const [savedRun, setSavedRun] = useState<RunState | null>(() => loadSavedRun());
  const [unlockedNextAsc, setUnlockedNextAsc] = useState<number | null>(null);
  const [run, setRun] = useState<RunState>(() => ({
    ...createNewRun('charmander', 0),
    screen: 'title',
  }));
  const [deckModalOpen, setDeckModalOpen] = useState(false);

  // Auto-save active run to localStorage
  useEffect(() => {
    try {
      if (run.screen === 'title') return;
      if (run.screen === 'victory' || run.screen === 'defeat') {
        localStorage.removeItem(RUN_SAVE_KEY);
        setSavedRun(null);
      } else {
        localStorage.setItem(RUN_SAVE_KEY, JSON.stringify(run));
        setSavedRun(run);
      }
    } catch {
      // Ignore storage errors
    }
  }, [run]);

  const handleImportBackup = useCallback(
    (code: string): { ok: boolean; message: string } => {
      const res = importMetaBackupCode(code, meta);
      if (!res.ok) return { ok: false, message: res.error };
      setMeta(res.meta);
      setSelectedAscension(res.meta.maxUnlockedAscension);
      return {
        ok: true,
        message: `恢复成功！当前已解锁 Lv.${res.meta.maxUnlockedAscension}，累计通关 ${res.meta.totalWins} 次。`,
      };
    },
    [meta]
  );

  const recordVictoryMeta = useCallback(
    (
      ascension: number,
      defeatedRed: boolean,
      defeatedMewtwo = false,
      arceusClear?: { trialLevel: number; pokemonLineId: string }
    ) => {
      setMeta((prev) => {
        const nextUnlock =
          ascension >= prev.maxUnlockedAscension && ascension < MAX_ASCENSION
            ? ascension + 1
            : prev.maxUnlockedAscension;
        if (nextUnlock > prev.maxUnlockedAscension) {
          setUnlockedNextAsc(nextUnlock);
        }
        const cleared = prev.clearedAscensions.includes(ascension)
          ? prev.clearedAscensions
          : [...prev.clearedAscensions, ascension];
        const unlockedPokemon =
          defeatedMewtwo && !prev.unlockedPokemon.includes('mewtwo')
            ? [...prev.unlockedPokemon, 'mewtwo']
            : prev.unlockedPokemon;

        let nextArceusLevel = prev.arceusTrialLevel ?? 1;
        const nextBestByPoke: Record<string, number> = { ...(prev.arceusBestByPokemon ?? {}) };
        if (arceusClear) {
          nextArceusLevel = Math.max(nextArceusLevel, arceusClear.trialLevel + 1);
          nextBestByPoke[arceusClear.pokemonLineId] = Math.max(
            nextBestByPoke[arceusClear.pokemonLineId] ?? 0,
            arceusClear.trialLevel
          );
        }

        const next: MetaProgress = {
          ...prev,
          maxUnlockedAscension: nextUnlock,
          clearedAscensions: cleared,
          unlockedPokemon,
          redDefeated: prev.redDefeated || defeatedRed,
          mewtwoDefeated: Boolean(prev.mewtwoDefeated || defeatedMewtwo),
          arceusTrialLevel: nextArceusLevel,
          arceusBestByPokemon: nextBestByPoke,
          totalWins: prev.totalWins + 1,
        };
        saveMeta(next);
        return next;
      });
    },
    []
  );

  const startRunAtLevel = useCallback(
    (level: number, starterId = selectedStarter, mewtwoMode = false, arceusMode = false) => {
      setDeckModalOpen(false);
      setUnlockedNextAsc(null);
      setSelectedAscension(mewtwoMode || arceusMode ? 5 : level);
      setMeta((prev) => {
        const next = { ...prev, totalRuns: prev.totalRuns + 1 };
        saveMeta(next);
        return next;
      });
      setRun(
        createNewRun(
          starterId,
          level,
          arceusMode ? false : mewtwoMode,
          arceusMode
            ? {
                arceusMode: true,
                trialLevel: meta.arceusTrialLevel ?? 1,
                beastAffinity: meta.beastAffinity ?? DEFAULT_BEAST_AFFINITY,
              }
            : undefined
        )
      );
    },
    [selectedStarter, meta.arceusTrialLevel, meta.beastAffinity]
  );

  const handleStartNewRun = useCallback(() => {
    startRunAtLevel(selectedAscension, selectedStarter, selectedMewtwoMode, selectedArceusMode);
  }, [selectedAscension, selectedStarter, selectedMewtwoMode, selectedArceusMode, startRunAtLevel]);

  const handleToggleMewtwoMode = useCallback((enabled: boolean) => {
    setSelectedMewtwoMode(enabled);
    if (enabled) setSelectedArceusMode(false);
  }, []);

  const handleToggleArceusMode = useCallback((enabled: boolean) => {
    setSelectedArceusMode(enabled);
    if (enabled) setSelectedMewtwoMode(false);
  }, []);

  const handleChooseCreationBlessing = useCallback((blessingId: CreationBlessingId) => {
    setRun((prev) => applyCreationBlessing(prev, blessingId));
  }, []);

  const handleResumeRun = useCallback(() => {
    if (!savedRun) return;
    setDeckModalOpen(false);
    setUnlockedNextAsc(null);
    setRun(savedRun);
  }, [savedRun]);

  const handleBackToTitle = useCallback(() => {
    setDeckModalOpen(false);
    setRun((prev) => ({
      ...prev,
      screen: 'title',
    }));
  }, []);

  const handleSelectNode = useCallback(
    (nodeId: string) => {
      setRun((prev) => enterMapNode(prev, nodeId, meta.beastAffinity ?? DEFAULT_BEAST_AFFINITY));
    },
    [meta.beastAffinity]
  );

  const handlePlayCard = useCallback((cardUid: string, targetEnemyUid?: string) => {
    setRun((prev) => playCardInCombat(prev, cardUid, targetEnemyUid));
  }, []);

  const handleResolveScry = useCallback((discardUids: string[]) => {
    setRun((prev) => resolveScryInCombat(prev, discardUids));
  }, []);

  const handleResolveRetain = useCallback((retainedUids: string[]) => {
    setRun((prev) => resolveRetainAndEndTurn(prev, retainedUids));
  }, []);

  const handleEndTurn = useCallback(() => {
    setRun((prev) => endPlayerTurn(prev));
  }, []);

  const handleClaimVictory = useCallback(() => {
    setRun((prev) => {
      if (!prev.combat) return prev;
      const reward = generateCombatReward(prev, prev.combat);
      const nextHp = reward.fullHealApplied
        ? prev.maxHp
        : reward.postBossHealAmount
          ? Math.min(prev.maxHp, prev.hp + reward.postBossHealAmount)
          : prev.hp;
      return {
        ...prev,
        hp: nextHp,
        rarePityOffset: reward.nextRarePityOffset ?? prev.rarePityOffset ?? 0,
        screen: 'reward',
        reward,
      };
    });
  }, []);

  const handleClaimGold = useCallback(() => {
    setRun((prev) => {
      if (!prev.reward || prev.reward.goldClaimed) return prev;
      return {
        ...prev,
        gold: prev.gold + prev.reward.gold,
        reward: { ...prev.reward, goldClaimed: true },
      };
    });
  }, []);

  const handlePickRewardCard = useCallback((defId: string) => {
    setRun((prev) => {
      if (!prev.reward || prev.reward.cardClaimed) return prev;
      return {
        ...prev,
        deck: [...prev.deck, createCardInstance(defId)],
        reward: { ...prev.reward, cardClaimed: true },
      };
    });
  }, []);

  const handleSkipRewardCard = useCallback(() => {
    setRun((prev) => {
      if (!prev.reward || prev.reward.cardClaimed) return prev;
      return {
        ...prev,
        reward: { ...prev.reward, cardClaimed: true },
      };
    });
  }, []);

  const handleClaimRewardItem = useCallback(() => {
    setRun((prev) => {
      if (!prev.reward || !prev.reward.itemReward || prev.reward.itemClaimed) return prev;
      const itemId = prev.reward.itemReward.id;
      const nextItems = prev.items.includes(itemId) ? prev.items : [...prev.items, itemId];
      return {
        ...prev,
        items: nextItems,
        reward: { ...prev.reward, itemClaimed: true },
      };
    });
  }, []);

  const handleContinueAfterReward = useCallback(() => {
    setRun((prev) => {
      if (!prev.reward) return { ...prev, screen: 'map', combat: null };

      let nextGold = prev.gold;
      if (!prev.reward.goldClaimed) {
        nextGold += prev.reward.gold;
      }

      // 道具允许玩家自由跳过（不再强制塞进背包！）
      const nextItems = prev.items;

      const nodeType = prev.combat?.nodeType;

      // 击败创世神阿尔宙斯 -> 试炼阶数永久 +1，记录该精灵冲层记录！
      if (nodeType === 'boss_arceus') {
        const clearedLevel = prev.arceusTrialLevel ?? 1;
        recordVictoryMeta(prev.ascension, false, false, {
          trialLevel: clearedLevel,
          pokemonLineId: prev.pokemonLineId,
        });
        return {
          ...prev,
          gold: nextGold,
          items: nextItems,
          defeatedArceus: true,
          screen: 'victory',
          combat: null,
          reward: null,
        };
      }

      // 击败超梦终极战 -> 终极胜利 & 永久解锁超梦！
      if (nodeType === 'boss_mewtwo') {
        recordVictoryMeta(prev.ascension, false, true);
        return {
          ...prev,
          gold: nextGold,
          items: nextItems,
          defeatedMewtwo: true,
          screen: 'victory',
          combat: null,
          reward: null,
        };
      }

      // 击败隐藏 Boss 赤红 -> 终极胜利
      if (nodeType === 'boss_red') {
        recordVictoryMeta(prev.ascension, true, false);
        return {
          ...prev,
          gold: nextGold,
          items: nextItems,
          defeatedRed: true,
          screen: 'victory',
          combat: null,
          reward: null,
        };
      }

      // 超梦异变模式：击败被控冠军或自身镜像 -> 进入超梦剧情对话
      if (prev.reward.enterMewtwoDialogue) {
        return {
          ...prev,
          gold: nextGold,
          items: nextItems,
          mewtwoDialoguePhase: prev.reward.enterMewtwoDialogue,
          screen: 'mewtwo_dialogue',
          combat: null,
          reward: null,
        };
      }

      // 击败冠军青绿
      if (nodeType === 'boss_champion') {
        if (prev.reward.unlockRedChallenge) {
          return {
            ...prev,
            gold: nextGold,
            items: nextItems,
            hp: prev.maxHp,
            screen: 'red_invite',
            combat: null,
            reward: null,
          };
        }
        recordVictoryMeta(prev.ascension, false);
        return {
          ...prev,
          gold: nextGold,
          items: nextItems,
          screen: 'victory',
          combat: null,
          reward: null,
        };
      }

      // 前三位四天王 / 三位龙神守护者战后进化
      if (prev.reward.pendingEvolutionToStage !== undefined) {
        return {
          ...prev,
          gold: nextGold,
          items: nextItems,
          screen: 'evolution',
          reward: {
            ...prev.reward,
            goldClaimed: true,
            itemClaimed: true,
          },
        };
      }

      // 阿尔宙斯试炼：击败骑拉帝纳（无需进化如超梦时）直接满血进入初始之间！
      if (prev.reward.enterArceusDialogue) {
        return {
          ...prev,
          gold: nextGold,
          items: nextItems,
          hp: prev.maxHp,
          screen: 'arceus_dialogue',
          combat: null,
          reward: null,
        };
      }

      // 推进到下一区域
      if (prev.reward.advanceToAct) {
        return transitionToNextAct(
          { ...prev, gold: nextGold, items: nextItems },
          prev.reward.advanceToAct
        );
      }

      return {
        ...prev,
        gold: nextGold,
        items: nextItems,
        screen: 'map',
        combat: null,
        reward: null,
      };
    });
  }, [recordVictoryMeta]);

  const handleConfirmEvolution = useCallback(
    (chosenCardDefId?: string, chosenBranchStage?: number) => {
      setRun((prev) => applyEvolution(prev, chosenCardDefId, chosenBranchStage));
    },
    []
  );

  const handleProceedMewtwoDialogue = useCallback(() => {
    setRun((prev) => {
      if (prev.mewtwoDialoguePhase === 'before_mirror') {
        return startMirrorBattle(prev);
      }
      if (prev.mewtwoDialoguePhase === 'before_mewtwo') {
        return startMewtwoFinalBattle(prev);
      }
      return { ...prev, screen: 'map', mewtwoDialoguePhase: null };
    });
  }, []);

  const handleProceedArceusDialogue = useCallback(() => {
    setRun((prev) => startArceusFinalBattle(prev));
  }, []);

  const handleFightRed = useCallback(() => {
    setRun((prev) => startSecretRedBattle(prev));
  }, []);

  const handleFinishAfterRedDecline = useCallback(() => {
    setRun((prev) => {
      recordVictoryMeta(prev.ascension, false);
      return { ...prev, screen: 'victory' };
    });
  }, [recordVictoryMeta]);

  const handleClaimTreasure = useCallback((itemId?: string) => {
    setRun((prev) => {
      if (!prev.treasure) return { ...prev, screen: 'map' };
      const nextItems =
        itemId && !prev.items.includes(itemId) ? [...prev.items, itemId] : prev.items;
      return {
        ...prev,
        gold: prev.gold + prev.treasure.gold,
        items: nextItems,
        treasure: null,
        screen: 'map',
      };
    });
  }, []);

  const handleClaimTreasureBonusCard = useCallback(() => {
    setRun((prev) => {
      if (!prev.treasure || !prev.treasure.bonusCard || prev.treasure.bonusCardClaimed) {
        return prev;
      }
      return {
        ...prev,
        deck: [...prev.deck, createCardInstance(prev.treasure.bonusCard.id)],
        treasure: { ...prev.treasure, bonusCardClaimed: true },
      };
    });
  }, []);

  const handleEventChoose = useCallback((choiceId: string) => {
    setRun((prev) => {
      const next = resolveEventChoice(prev, choiceId);
      const gainedBeast: BeastId | null = next.pendingBeastAffinityGain ?? null;
      if (gainedBeast) {
        let justUnlocked = false;
        setMeta((mPrev) => {
          const curAff = mPrev.beastAffinity ?? { ...DEFAULT_BEAST_AFFINITY };
          const beforeVal = curAff[gainedBeast] ?? 0;
          const afterVal = Math.min(3, beforeVal + 1);
          if (beforeVal < 3 && afterVal >= 3) {
            justUnlocked = true;
          }
          const nextAff = { ...curAff, [gainedBeast]: afterVal };
          const allBeastsMaxed =
            nextAff.raikou >= 3 && nextAff.entei >= 3 && nextAff.suicune >= 3;
          const nextUnlocked =
            allBeastsMaxed && !mPrev.unlockedPokemon.includes('hooh')
              ? [...mPrev.unlockedPokemon, 'hooh']
              : mPrev.unlockedPokemon;
          const updatedMeta: MetaProgress = {
            ...mPrev,
            unlockedPokemon: nextUnlocked,
            beastAffinity: nextAff,
          };
          saveMeta(updatedMeta);
          return updatedMeta;
        });

        // 若刚刚达到 3/3 满好感，在本局立刻激活该圣兽祝福！
        const curBlessings = next.activeBeastBlessings ?? [];
        const updatedBlessings =
          justUnlocked && !curBlessings.includes(gainedBeast)
            ? [...curBlessings, gainedBeast]
            : curBlessings;
        const suicuneBonus =
          justUnlocked && gainedBeast === 'suicune' && !curBlessings.includes('suicune') ? 12 : 0;

        return {
          ...next,
          maxHp: next.maxHp + suicuneBonus,
          hp: next.hp + suicuneBonus,
          activeBeastBlessings: updatedBlessings,
          pendingBeastAffinityGain: null,
        };
      }
      return next;
    });
  }, []);

  const handleEventPickCard = useCallback((cardUid: string) => {
    setRun((prev) => resolveEventCardPick(prev, cardUid));
  }, []);

  const handleEventCancelPick = useCallback(() => {
    setRun((prev) =>
      prev.activeEvent
        ? { ...prev, activeEvent: { ...prev.activeEvent, pickingCardMode: null } }
        : prev
    );
  }, []);

  const handleLeaveEvent = useCallback(() => {
    setRun((prev) => ({ ...prev, activeEvent: null, screen: 'map' }));
  }, []);

  const handleCenterRest = useCallback(() => {
    setRun((prev) => {
      const asc = getAscensionInfo(prev.ascension);
      const heal = Math.round(prev.maxHp * asc.centerHealRatio);
      return {
        ...prev,
        hp: Math.min(prev.maxHp, prev.hp + heal),
        screen: 'map',
      };
    });
  }, []);

  const handleCenterUpgrade = useCallback((cardUid: string) => {
    setRun((prev) => ({
      ...prev,
      deck: prev.deck.map((c) => (c.uid === cardUid ? { ...c, upgraded: true } : c)),
      screen: 'map',
    }));
  }, []);

  const handleShopBuyCard = useCallback((index: number) => {
    setRun((prev) => {
      if (!prev.shop) return prev;
      const entry = prev.shop.cards[index];
      if (!entry || entry.sold || prev.gold < entry.price) return prev;
      const nextCards = prev.shop.cards.map((c, i) =>
        i === index ? { ...c, sold: true } : c
      );
      return {
        ...prev,
        gold: prev.gold - entry.price,
        deck: [...prev.deck, createCardInstance(entry.def.id)],
        shop: { ...prev.shop, cards: nextCards },
      };
    });
  }, []);

  const handleShopBuyConsumable = useCallback((index: number) => {
    setRun((prev) => {
      if (!prev.shop || !prev.shop.consumables) return prev;
      const entry = prev.shop.consumables[index];
      if (!entry || entry.sold || prev.gold < entry.price) return prev;
      const nextConsumables = prev.shop.consumables.map((c, i) =>
        i === index ? { ...c, sold: true } : c
      );
      return {
        ...prev,
        gold: prev.gold - entry.price,
        deck: [...prev.deck, createCardInstance(entry.def.id)],
        shop: { ...prev.shop, consumables: nextConsumables },
      };
    });
  }, []);

  const handleShopBuyItem = useCallback((index: number) => {
    setRun((prev) => {
      if (!prev.shop) return prev;
      const entry = prev.shop.items[index];
      if (!entry || entry.sold || prev.gold < entry.price) return prev;
      const nextItemsShop = prev.shop.items.map((it, i) =>
        i === index ? { ...it, sold: true } : it
      );
      const nextOwned = prev.items.includes(entry.def.id)
        ? prev.items
        : [...prev.items, entry.def.id];
      return {
        ...prev,
        gold: prev.gold - entry.price,
        items: nextOwned,
        shop: { ...prev.shop, items: nextItemsShop },
      };
    });
  }, []);

  const handleShopRemoveCard = useCallback((cardUid: string) => {
    setRun((prev) => {
      if (!prev.shop || prev.shop.removedCard || prev.gold < prev.shop.removePrice) {
        return prev;
      }
      return {
        ...prev,
        gold: prev.gold - prev.shop.removePrice,
        cardsRemovedCount: (prev.cardsRemovedCount ?? 0) + 1,
        deck: prev.deck.filter((c) => c.uid !== cardUid),
        shop: { ...prev.shop, removedCard: true },
      };
    });
  }, []);

  const handleLeaveShop = useCallback(() => {
    setRun((prev) => ({ ...prev, screen: 'map', shop: null }));
  }, []);

  return (
    <div className="app-shell">
      {run.screen !== 'title' && (
        <TopHud
          run={run}
          onOpenDeck={() => setDeckModalOpen(true)}
          onRestart={handleBackToTitle}
        />
      )}

      {run.screen === 'title' && (
        <TitleScreen
          selectedStarter={selectedStarter}
          selectedAscension={selectedAscension}
          selectedMewtwoMode={selectedMewtwoMode}
          selectedArceusMode={selectedArceusMode}
          meta={meta}
          hasSavedRun={Boolean(savedRun)}
          savedRunSummary={
            savedRun
              ? `${getPokemonStage(savedRun.pokemonLineId, savedRun.stageIndex).name} · ${savedRun.arceusMode ? `创世试炼 Lv.${savedRun.arceusTrialLevel ?? 1} ` : savedRun.mewtwoMode ? '超梦异变 ' : ''}Act ${savedRun.act}`
              : undefined
          }
          onChangeStarter={setSelectedStarter}
          onChangeAscension={setSelectedAscension}
          onToggleMewtwoMode={handleToggleMewtwoMode}
          onToggleArceusMode={handleToggleArceusMode}
          onImportBackup={handleImportBackup}
          onStart={handleStartNewRun}
          onResume={handleResumeRun}
        />
      )}

      {run.screen === 'arceus_blessing' && (
        <ArceusBlessingScreen run={run} onChooseBlessing={handleChooseCreationBlessing} />
      )}

      {run.screen === 'map' && <MapScreen run={run} onSelectNode={handleSelectNode} />}

      {run.screen === 'combat' && run.combat && (
        <CombatScreen
          run={run}
          onPlayCard={handlePlayCard}
          onResolveScry={handleResolveScry}
          onResolveRetain={handleResolveRetain}
          onEndTurn={handleEndTurn}
          onClaimVictory={handleClaimVictory}
        />
      )}

      {run.screen === 'reward' && run.reward && (
        <RewardScreen
          run={run}
          onClaimGold={handleClaimGold}
          onPickCard={handlePickRewardCard}
          onSkipCard={handleSkipRewardCard}
          onClaimItem={handleClaimRewardItem}
          onContinue={handleContinueAfterReward}
        />
      )}

      {run.screen === 'treasure' && run.treasure && (
        <TreasureScreen
          run={run}
          onClaimTreasure={handleClaimTreasure}
          onClaimBonusCard={handleClaimTreasureBonusCard}
        />
      )}

      {run.screen === 'event' && run.activeEvent && (
        <EventScreen
          run={run}
          onChoose={handleEventChoose}
          onPickCard={handleEventPickCard}
          onCancelPick={handleEventCancelPick}
          onLeave={handleLeaveEvent}
        />
      )}

      {run.screen === 'evolution' && (
        <EvolutionScreen run={run} onConfirmEvolution={handleConfirmEvolution} />
      )}

      {run.screen === 'red_invite' && (
        <RedInviteScreen
          onFightRed={handleFightRed}
          onFinishVictory={handleFinishAfterRedDecline}
        />
      )}

      {run.screen === 'mewtwo_dialogue' && run.mewtwoDialoguePhase && (
        <MewtwoDialogueScreen
          phase={run.mewtwoDialoguePhase}
          run={run}
          onProceed={handleProceedMewtwoDialogue}
        />
      )}

      {run.screen === 'arceus_dialogue' && (
        <ArceusDialogueScreen run={run} onProceed={handleProceedArceusDialogue} />
      )}

      {run.screen === 'center' && (
        <CenterScreen
          run={run}
          onRest={handleCenterRest}
          onUpgradeCard={handleCenterUpgrade}
        />
      )}

      {run.screen === 'shop' && run.shop && (
        <ShopScreen
          run={run}
          onBuyCard={handleShopBuyCard}
          onBuyConsumable={handleShopBuyConsumable}
          onBuyItem={handleShopBuyItem}
          onRemoveCard={handleShopRemoveCard}
          onLeave={handleLeaveShop}
        />
      )}

      {(run.screen === 'victory' || run.screen === 'defeat') && (
        <EndScreen
          run={run}
          won={run.screen === 'victory'}
          unlockedNextAscension={unlockedNextAsc}
          onBackToTitle={handleBackToTitle}
          onStartNextAscension={(lvl) => startRunAtLevel(lvl, run.pokemonLineId)}
        />
      )}

      {deckModalOpen && (
        <DeckModal
          title="当前牌组"
          subtitle="包含初始基础牌、同属性共通牌与进化线专属技"
          cards={run.deck}
          onClose={() => setDeckModalOpen(false)}
        />
      )}
    </div>
  );
};
