import type { ReactElement } from "react";

import { flex } from "./style";

export interface TamponLieuProps {
  texte: string;
  couleur: string;
  fond: string;
  taille: number;
  angle?: number | undefined;
}

/** Tampon de lieu (D11) : capitales espacées, seul endroit de la charte où elles sont permises. */
export function TamponLieu({
  texte,
  couleur,
  fond,
  taille,
  angle = -4,
}: TamponLieuProps): ReactElement {
  return (
    <div
      style={flex({
        alignSelf: "flex-start",
        color: couleur,
        background: fond,
        border: `${Math.max(3, taille * 0.12)}px solid ${couleur}`,
        borderRadius: taille * 0.4,
        padding: `${taille * 0.4}px ${taille * 0.8}px`,
        fontFamily: "Manrope",
        fontWeight: 800,
        fontSize: taille,
        lineHeight: 1,
        letterSpacing: taille * 0.14,
        textTransform: "uppercase",
        transform: `rotate(${angle}deg)`,
      })}
    >
      {texte}
    </div>
  );
}
