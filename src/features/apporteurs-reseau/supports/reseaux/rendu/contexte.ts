import type { ReactElement } from "react";
import type { jetonsFiche } from "@/lib/equipe/palette";
import type { PersonneKit, SpecVisuel } from "../types";

/** Ce que reçoit un gabarit : tout est déjà résolu, aucun accès disque ni base. */
export interface ContexteGabarit {
  p: PersonneKit;
  spec: SpecVisuel;
  jetons: ReturnType<typeof jetonsFiche>;
  /** Logo officiel en data URL, octet pour octet. */
  logo: string;
  /** Photo publique en PNG data URL, ou `null`. */
  photo: string | null;
  /**
   * Mode contrôle (plan § 9.3) : fond blanc, décor et photo masqués, textes et repère en noir. Les briques le
   * respectent ; un gabarit n'a rien à faire de plus que de les utiliser.
   */
  controle: boolean;
}

export type Gabarit = (ctx: ContexteGabarit) => ReactElement;
export type RegistreGabarits = Partial<Record<SpecVisuel["gabarit"], Gabarit>>;
