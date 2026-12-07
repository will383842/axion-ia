// L'échange d'où part « Ouvrir le dossier et le contrat » (bandeau de la fiche apporteur).
// Les rendez-vous arrivent déjà triés : ceux de la fiche affichée d'abord, puis ceux des autres
// lignes de la même personne. Seul un échange APPORTEUR non annulé convient : un appel client de la
// même personne (même plus récent) n'ouvre jamais un contrat.

import type { UnifiedRdv } from "./types";

export function echangeAOuvrir(
  rdvs: readonly Pick<UnifiedRdv, "source" | "status" | "typeRendezVous" | "sourceRecordId">[],
): string | null {
  return (
    rdvs.find(
      (r) => r.source === "calendly" && r.status !== "canceled" && r.typeRendezVous === "apporteur",
    )?.sourceRecordId ?? null
  );
}
