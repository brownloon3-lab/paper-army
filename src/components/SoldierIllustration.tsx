import type { SoldierType } from '../game/types'

type SoldierIllustrationProps = {
  type: SoldierType
  className?: string
}

export function SoldierIllustration({
  type,
  className = 'soldier-preview',
}: SoldierIllustrationProps) {
  const weapon =
    type === 'archer'
      ? 'M24 19 Q31 25 24 31 M24 19 L24 31 '
      : type === 'spearman'
        ? 'M24 32 L29 8 '
        : type === 'shield-guard'
          ? 'M17 21 A6 6 0 1 0 17 33 M17 21 L17 33'
          : type === 'medic'
            ? 'M24 31 L25 13 M21 19 L29 19'
            : type === 'engineer'
              ? 'M24 32 L27 14 M22 17 L31 17 M22 17 L31 24'
              : type === 'ink-farmer'
                ? 'M24 31 L26 15 Q31 17 30 23 Q30 27 25 27'
                : 'M24 32 L27 12'
                  

  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="9" r="5" />
      <path d="M20 14V27M20 18L13 23M20 18L27 23M20 27L14 37M20 27L26 37" />
      <path d={weapon} />
      <circle className="soldier-mark" cx="18" cy="8" r="1" />
      <circle className="soldier-mark" cx="22" cy="8" r="1" />
    </svg>
  )
}
