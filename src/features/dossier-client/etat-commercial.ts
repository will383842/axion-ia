/**
 * L'état commercial d'une fiche, en mots simples (lot L1a).
 *
 * Une demande reçue devient un PROSPECT tout seul ; elle ne devient CLIENT que lorsqu'un
 * devis est accepté (dans la console, ou signé par les deux parties). Ce module ne fait que
 * nommer l'état : il n'écrit jamais `Client.statut`.
 *
 * Pur : aucune I/O. Le `satisfies` force à nommer chaque statut si l'énumération grandit.
 */

import type { ClientStatut } from "../../../prisma/generated/client";

export interface EtatCommercial {
  libelle: string;
  /** Vrai seulement quand le mot « client » est juste. */
  estClient: boolean;
  ton: "neutral" | "info" | "success" | "warning";
}

export const ETAT_COMMERCIAL = {
  prospect: { libelle: "Prospect", estClient: false, ton: "info" },
  devis_envoye: { libelle: "Devis envoyé", estClient: false, ton: "warning" },
  client_actif: { libelle: "Client", estClient: true, ton: "success" },
  client_inactif: { libelle: "Ancien client", estClient: true, ton: "neutral" },
  perdu: { libelle: "Perdu", estClient: false, ton: "neutral" },
} as const satisfies Record<ClientStatut, EtatCommercial>;

export function etatCommercial(statut: ClientStatut): EtatCommercial {
  return ETAT_COMMERCIAL[statut];
}

/** La phrase posée sous la pastille. */
export const PHRASE_DEVIENT_CLIENT =
  "Devient client automatiquement quand un devis est accepté (accepté dans la console, ou signé par les deux parties).";
