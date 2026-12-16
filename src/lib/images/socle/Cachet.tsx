import type { ReactElement, ReactNode } from "react";

import { flex } from "./style";

export interface CachetProps {
  diametre: number;
  fond: string;
  couleur: string;
  /** Texte du cachet (D10). Ignoré si `enfants` est fourni. */
  texte?: string | undefined;
  taille?: number | undefined;
  angle?: number | undefined;
  /** Anneau de couleur (liseré). */
  anneau?: string | undefined;
  enfants?: ReactNode | undefined;
}

/** Cachet rond (D10) : texte centré, ou contenu libre (carte de France). */
export function Cachet({
  diametre,
  fond,
  couleur,
  texte,
  taille = 20,
  angle = -8,
  anneau,
  enfants,
}: CachetProps): ReactElement {
  return (
    <div
      style={flex({
        width: diametre,
        height: diametre,
        borderRadius: diametre / 2,
        background: fond,
        color: couleur,
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        fontFamily: "Manrope",
        fontWeight: 800,
        fontSize: taille,
        lineHeight: 1.15,
        padding: diametre * 0.12,
        border: anneau ? `${Math.max(4, diametre * 0.03)}px solid ${anneau}` : undefined,
        transform: angle ? `rotate(${angle}deg)` : undefined,
      })}
    >
      {enfants ?? texte}
    </div>
  );
}
