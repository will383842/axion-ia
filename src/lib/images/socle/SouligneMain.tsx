import type { ReactElement } from "react";

import { flex } from "./style";

export interface SouligneMainProps {
  l: number;
  couleur: string;
  epaisseur?: number | undefined;
}

/** Souligné à la main (D1) : un trait de feutre ondulé. Décor seulement, jamais porteur de texte. */
export function SouligneMain({ l, couleur, epaisseur = 10 }: SouligneMainProps): ReactElement {
  const h = Math.round(l * 0.057);
  return (
    <div style={flex({ width: l, height: Math.max(h, epaisseur + 6) })}>
      <svg width={String(l)} height={String(Math.max(h, epaisseur + 6))} viewBox="0 0 420 24">
        <path
          d="M6 16 C 80 4, 200 4, 300 12 S 390 14, 414 8"
          stroke={couleur}
          strokeWidth={String((epaisseur * 420) / l)}
          strokeLinecap="round"
          fill="none"
        />
      </svg>
    </div>
  );
}
