import React, { useCallback, useEffect, useState } from 'react';
import { CombatScreen } from './components/CombatScreen';
import { DeckModal } from './components/DeckModal';
import { MapScreen } from './components/MapScreen';
import {
  CenterScreen,
  EndScreen,
  EvolutionScreen,
  RewardScreen,
  ShopScreen,
  TitleScreen,
} from './components/MetaScreens';
import { TopHud } from './components/TopHud';
import { endPlayerTurn, playCardInCombat } from './engine/combatEngine';
import {
  applyEvolution,
  createCardInstance,
  createNewRun,
  enterMapNode,
  generateCombatReward,
} from './engine/runEngine';
import { RunState } from './types/game';

const SAVE_KEY = 'poke-spire-run-v1';

function loadSavedRun(): RunState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RunState;
    if (!parsed || !parsed.deck || !parsed.map || parsed.screen === 'title') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const App: React.FC = () => {
  const [savedRun, setSavedRun] = useState<RunState | null>(() => loadSavedRun());
  const [run, setRun] = useState<RunState>(() => ({
    ...createNewRun('charmander'),
    screen: 'title',
  }));
  const [deckModalOpen, setDeckModalOpen] = useState(false);

  useEffect(() => {
    try {
      if (run.screen === 'title') return;
      if (run.screen === 'victory' || run.screen === 'defeat') {
        localStorage.removeItem(SAVE_KEY);
        setSavedRun(null);
      } else {
        localStorage.setItem(SAVE_KEY, JSON.stringify(run));
        setSavedRun(run);
      }
    } catch {
      // Ignore storage quota / private mode failures
    }
  }, [run]);

  const handleStartNewRun = useCallback(() => {
    setDeckModalOpen(false);
    const fresh = createNewRun('charmander');
    setRun(fresh);
  }, []);

  const handleResumeRun = useCallback(() => {
    if (!savedRun) return;
    setDeckModalOpen(false);
    setRun(savedRun);
  }, [savedRun]);

  const handleBackToTitle = useCallback(() => {
    setDeckModalOpen(false);
    setRun((prev) => ({
      ...prev,
      screen: 'title',
    }));
  }, []);

  const handleSelectNode = useCallback((nodeId: string) => {
    setRun((prev) => enterMapNode(prev, nodeId));
  }, []);

  const handlePlayCard = useCallback((cardUid: string, targetEnemyUid?: string) => {
    setRun((prev) => playCardInCombat(prev, cardUid, targetEnemyUid));
  }, []);

  const handleEndTurn = useCallback(() => {
    setRun((prev) => endPlayerTurn(prev));
  }, []);

  const handleClaimVictory = useCallback(() => {
    setRun((prev) => {
      if (!prev.combat) return prev;
      const reward = generateCombatReward(prev, prev.combat);
      return {
        ...prev,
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

      // 自动兜底领取忘记点的金币与 Boss 道具
      let nextGold = prev.gold;
      if (!prev.reward.goldClaimed) {
        nextGold += prev.reward.gold;
      }

      let nextItems = prev.items;
      if (prev.reward.itemReward && !prev.reward.itemClaimed) {
        const id = prev.reward.itemReward.id;
        if (!nextItems.includes(id)) {
          nextItems = [...nextItems, id];
        }
      }

      if (prev.combat?.nodeType === 'final_boss') {
        return {
          ...prev,
          gold: nextGold,
          items: nextItems,
          screen: 'victory',
          combat: null,
          reward: null,
        };
      }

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

      return {
        ...prev,
        gold: nextGold,
        items: nextItems,
        screen: 'map',
        combat: null,
        reward: null,
      };
    });
  }, []);

  const handleConfirmEvolution = useCallback((chosenCardDefId?: string) => {
    setRun((prev) => applyEvolution(prev, chosenCardDefId));
  }, []);

  const handleCenterRest = useCallback(() => {
    setRun((prev) => {
      const heal = Math.round(prev.maxHp * 0.35);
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
          onStart={handleStartNewRun}
          hasSavedRun={Boolean(savedRun)}
          savedFloor={savedRun?.currentFloor ?? 0}
          onResume={handleResumeRun}
        />
      )}

      {run.screen === 'map' && <MapScreen run={run} onSelectNode={handleSelectNode} />}

      {run.screen === 'combat' && run.combat && (
        <CombatScreen
          run={run}
          onPlayCard={handlePlayCard}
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

      {run.screen === 'evolution' && (
        <EvolutionScreen run={run} onConfirmEvolution={handleConfirmEvolution} />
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
          onBuyItem={handleShopBuyItem}
          onRemoveCard={handleShopRemoveCard}
          onLeave={handleLeaveShop}
        />
      )}

      {(run.screen === 'victory' || run.screen === 'defeat') && (
        <EndScreen
          run={run}
          won={run.screen === 'victory'}
          onRestart={handleStartNewRun}
        />
      )}

      {deckModalOpen && (
        <DeckModal
          title="当前牌组"
          subtitle="包含初始基础牌、火系共通牌与小火龙专属技"
          cards={run.deck}
          onClose={() => setDeckModalOpen(false)}
        />
      )}
    </div>
  );
};
