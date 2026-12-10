import type { ReactElement } from "react";
import type { jetonsFiche } from "@/lib/equipe/palette";
import type { PersonneKit, SpecVisuel } from "../types";
import type { Mesureur } from "./mesure";
import type { PoliceSatori } from "./polices";

/** Ce que reçoit un gabarit : tout est déjà résolu, aucun accès disque ni base. */
export interface ContexteGabarit {
  p: PersonneKit;
  spec: SpecVisuel;
  jetons: ReturnType<typeof jetonsFiche>;
  /** Logo officiel en data URL, octet pour octet. */
  logo: string;
  /** Photo publique en PNG data URL, ou `null`. */
  photo: string | null;
  /** Les polices de satori (le cachet dessine son texte circulaire dans sa propre image). */
  polices: PoliceSatori[];
  /** Mesure d'un texte en Manrope 700 ou 800 (largeur en px, sans retour à la ligne). */
  mesurer: (poids: 700 | 800) => Mesureur;
}

export type Gabarit = (ctx: ContexteGabarit) => ReactElement | Promise<ReactElement>;
export type RegistreGabarits = Partial<Record<SpecVisuel["gabarit"], Gabarit>>;
