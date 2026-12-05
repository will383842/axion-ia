// Effet de chaque motif « Ne pas solliciter » / « Révoquer » (L13). Fichier PUR.
//
// 🔴 Le menu proposait « Autre raison » par DÉFAUT sans dire ce qu'il fait. Réponse mesurée en
// local (essai L13) : « Autre raison » n'écarte QUE la prestation concernée ; les trois autres
// motifs (`MOTIFS_JAMAIS_RESOLLICITER`) interdisent en plus toute future demande à la même
// adresse. L'écran le dit désormais, à partir de cette seule source.

import { MOTIFS_REVOCATION_INVITATION, type MotifRevocationInvitation } from "./config";
import { MOTIFS_JAMAIS_RESOLLICITER } from "./demandes";

export const LIBELLE_MOTIF_REVOCATION: Readonly<Record<MotifRevocationInvitation, string>> = {
  remise_temoignage: "Remise contre témoignage",
  client_refuse: "Ne souhaite pas être sollicité",
  litige: "Litige en cours",
  autre: "Autre raison",
};

/** Vrai si le motif interdit aussi toute future demande à la même adresse e-mail. */
export function motifBloqueAdresse(motif: MotifRevocationInvitation): boolean {
  return (MOTIFS_JAMAIS_RESOLLICITER as readonly string[]).includes(motif);
}

/** Effet en clair d'un motif, pour l'écran et pour le message de confirmation. */
export function effetMotifRevocation(motif: MotifRevocationInvitation): string {
  return motifBloqueAdresse(motif)
    ? "Cette prestation ne sera pas sollicitée, et aucune autre prestation de cette adresse e-mail non plus."
    : "Cette prestation seulement : une autre prestation de la même adresse pourra être sollicitée.";
}

/** Une ligne par motif, dans l'ordre du menu. */
export function effetsDesMotifs(): ReadonlyArray<{
  motif: MotifRevocationInvitation;
  libelle: string;
  effet: string;
}> {
  return MOTIFS_REVOCATION_INVITATION.map((motif) => ({
    motif,
    libelle: LIBELLE_MOTIF_REVOCATION[motif],
    effet: effetMotifRevocation(motif),
  }));
}
