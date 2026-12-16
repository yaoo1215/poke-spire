import React, { useEffect, useState } from 'react';
import {
  getLocalSpritePngFallback,
  getLocalSpriteUrl,
  getRemoteSpriteFallback,
} from '../data/pokemon';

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
  const [stage, setStage] = useState<'local_gif' | 'local_png' | 'remote' | 'svg'>('local_gif');

  useEffect(() => {
    setStage('local_gif');
  }, [dexId]);

  if (stage === 'svg') {
    return (
      <div
        className={`sprite-fallback ${className}`}
        style={{ width: size * 0.72, height: size * 0.72 }}
      >
        {name}
      </div>
    );
  }

  const src =
    stage === 'local_gif'
      ? getLocalSpriteUrl(dexId)
      : stage === 'local_png'
        ? getLocalSpritePngFallback(dexId)
        : getRemoteSpriteFallback(dexId);

  const isPixelGif = stage === 'local_gif' && dexId !== 10034;

  return (
    <img
      src={src}
      alt={name}
      className={`sprite-img ${isPixelGif ? 'pixel-art' : ''} ${className}`}
      style={{ width: size, height: size }}
      onError={() => {
        setStage((prev) =>
          prev === 'local_gif'
            ? 'local_png'
            : prev === 'local_png'
              ? 'remote'
              : 'svg'
        );
      }}
      draggable={false}
    />
  );
};
