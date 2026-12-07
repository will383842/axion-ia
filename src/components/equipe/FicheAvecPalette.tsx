import type { CSSProperties, ReactNode } from "react";
import { styleFiche, type PaletteFiche } from "@/lib/equipe/palette";

/** Racine de la fiche : porte les jetons `--fiche-*` selon la palette (absente = repli). */
export function FicheAvecPalette({
  palette,
  children,
}: {
  palette: PaletteFiche | null;
  children: ReactNode;
}) {
  return (
    <div
      data-fiche=""
      data-palette={palette ?? undefined}
      style={styleFiche(palette) as CSSProperties}
    >
      {children}
    </div>
  );
}
