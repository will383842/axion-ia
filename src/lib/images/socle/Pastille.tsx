import type { ReactElement } from "react";

import { flex } from "./style";

export interface PastilleProps {
  texte: string;
  fond: string;
  couleur: string;
  taille: number;
  /** Inclinaison en degrés (D12, pilules inclinées). */
  angle?: number | undefined;
}

/** Pastille arrondie (D12). */
export function Pastille({ texte, fond, couleur, taille, angle = 0 }: PastilleProps): ReactElement {
  return (
    <div
      style={flex({
        alignSelf: "flex-start",
        background: fond,
        color: couleur,
        fontFamily: "Manrope",
        fontWeight: 800,
        fontSize: taille,
        lineHeight: 1,
        padding: `${taille * 0.42}px ${taille * 0.8}px`,
        borderRadius: 999,
        transform: angle ? `rotate(${angle}deg)` : undefined,
      })}
    >
      {texte}
    </div>
  );
}
