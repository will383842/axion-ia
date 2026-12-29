// Échelle typographique de la page Rejoindre (décision de Will, 08/12/2026 ; remplace « corps ≤ 17 px »).
// Jetons posés en variables CSS sur le conteneur de la page ; les classes les lisent.
// Titres : classes `p27-h` du socle 2027, qui lisent `--fs-h1`, `--fs-h2` et `--fs-h3` posés ici.
import type { CSSProperties } from "react";

export const JETONS_TYPO = {
  "--fs-body": "clamp(1.125rem,1.05rem + 0.3vw,1.25rem)",
  "--fs-h1": "clamp(2.25rem, 1rem + 5vw, 5rem)",
  "--fs-h2": "clamp(1.85rem, 1rem + 3vw, 3.5rem)",
  "--fs-h3": "1.375rem",
  "--fs-small": "1rem",
  "--fs-btn": "1.125rem",
  "--fs-num": "clamp(2.5rem,6vw,3.5rem)",
} as const;

export const STYLE_TYPO = JETONS_TYPO as unknown as CSSProperties;

export const T_CORPS = "text-[length:var(--fs-body)]";
export const T_PETIT = "text-[length:var(--fs-small)]";
export const T_BOUTON = "text-[length:var(--fs-btn)]";
export const T_CHIFFRE = "text-[length:var(--fs-num)]";
