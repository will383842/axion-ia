/** Types partagés entre les actions serveur et le composeur (aucun code d'exécution). */

import type {
  DestinataireDuComposeur,
  DestinataireMasque,
  DestinatairePossible,
} from "@/lib/email-manuel/composeur";
import type { VueBrouillon } from "@/server/email-manuel/brouillon";
import type { ApercuFige } from "@/server/email-manuel/geler";
import type { PieceMontree } from "@/server/email-manuel/pieces-envoi";

export type {
  DestinataireDuComposeur,
  DestinataireMasque,
  DestinatairePossible,
  VueBrouillon,
  ApercuFige,
  PieceMontree,
};

export interface ErreurAction {
  readonly ok: false;
  readonly message: string;
}

export interface OuvertureComposeur {
  readonly ok: true;
  readonly brouillon: VueBrouillon;
  readonly destinataires: ReadonlyArray<DestinataireDuComposeur>;
  readonly pieces: ReadonlyArray<PieceMontree>;
}
