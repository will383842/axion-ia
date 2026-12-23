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

/**
 * L'échange que le bandeau ET la liste ouvrent pour un retenu sans contrat : l'échange noté
 * « retenu » (celui de la liste, `suivi.echangeRetenuId`) quand il existe ; sinon seulement,
 * le premier échange apporteur non annulé.
 */
export async function echangeDuBandeau(
  echangeRetenuId: string | null | undefined,
  chargerRdvs: () => Promise<Parameters<typeof echangeAOuvrir>[0]>,
): Promise<string | null> {
  return echangeRetenuId ?? echangeAOuvrir(await chargerRdvs());
}
