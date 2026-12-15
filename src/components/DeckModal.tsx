import React from 'react';
import { CardInstance } from '../types/game';
import { CardView } from './CardView';

interface DeckModalProps {
  title: string;
  subtitle?: string;
  cards: CardInstance[];
  onSelectCard?: (card: CardInstance) => void;
  onClose: () => void;
}

export const DeckModal: React.FC<DeckModalProps> = ({
  title,
  subtitle,
  cards,
  onSelectCard,
  onClose,
}) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
            gap: 12,
          }}
        >
          <div>
            <h3 style={{ margin: 0 }}>{title}（共 {cards.length} 张）</h3>
            {subtitle && (
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                {subtitle}
              </p>
            )}
          </div>
          <button type="button" className="btn" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="cards-grid">
          {cards.map((card) => (
            <CardView
              key={card.uid}
              card={card}
              playable={Boolean(onSelectCard)}
              canAfford
              onClick={onSelectCard ? () => onSelectCard(card) : undefined}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
