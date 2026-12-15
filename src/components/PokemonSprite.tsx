import React, { useState } from 'react';
import { getPokemonFallbackSpriteUrl, getPokemonSpriteUrl } from '../data/pokemon';

interface PokemonSpriteProps {
  dexId: number;
  name: string;
  size?: number;
  className?: string;
}

export const PokemonSprite: React.FC<PokemonSpriteProps> = ({
  dexId,
  name,
  size = 132,
  className = '',
}) => {
  const [stage, setStage] = useState<'primary' | 'fallback' | 'svg'>('primary');

  if (stage === 'svg') {
    return (
      <div className={`sprite-fallback ${className}`} style={{ width: size * 0.72, height: size * 0.72 }}>
        {name}
      </div>
    );
  }

  const src =
    stage === 'primary'
      ? getPokemonSpriteUrl(dexId)
      : getPokemonFallbackSpriteUrl(dexId);

  return (
    <img
      src={src}
      alt={name}
      className={`sprite-img ${className}`}
      style={{ width: size, height: size }}
      onError={() => {
        setStage((prev) => (prev === 'primary' ? 'fallback' : 'svg'));
      }}
      draggable={false}
    />
  );
};
