// LE FIL DE TOUTES LES DEMANDES D'UNE PERSONNE (lot L6, 2026-12).
//
// La fiche d'une personne réunit les fils de ses demandes ordinaires : envoyés et reçus, de la plus
// ancienne à la plus récente. Deux étages, comme `fil-conversation.ts` :
//   · `reunirFils` — PURE : ordre, sans doublon, sources en panne annoncées. Testée sans base.
//   · `lireFilPersonne` — une lecture par demande (`lireFilConversation`, qui ne lève jamais).
//
// Aucune écriture. Le texte d'un message n'est lu que si `voitCorps` (`peutVoirEmailsDesFiches`).

import {
  LIBELLE_SOURCE,
  lireFilConversation,
  type Fil,
  type OptionsFil,
  type SourceFil,
} from "@/features/echanges/fil-conversation";

/** Au plus ce nombre de demandes, les plus récentes : chaque demande coûte quatre lectures. */
export const MAX_DEMANDES_DU_FIL = 10;

const ORDRE_SOURCE: Readonly<Record<SourceFil, number>> = {
  demande: 0,
  automatiques: 1,
  console: 2,
  zoho: 3,
  recues: 4,
};

/** Réunit des fils : tout dans l'ordre du temps, sans doublon de clé. */
export function reunirFils(fils: readonly Fil[]): Fil {
  const vues = new Set<string>();
  const entrees = fils
    .flatMap((f) => f.entrees)
    .filter((e) => {
      if (vues.has(e.cle)) return false;
      vues.add(e.cle);
      return true;
    })
    .sort(
      (a, b) =>
        a.date.getTime() - b.date.getTime() || ORDRE_SOURCE[a.source] - ORDRE_SOURCE[b.source],
    );
  const enPanne = (Object.keys(LIBELLE_SOURCE) as SourceFil[]).filter((s) =>
    fils.some((f) => f.enPanne.includes(s)),
  );
  return { entrees, enPanne };
}

export async function lireFilPersonne(
  submissionIds: readonly string[],
  options: OptionsFil,
  onErreur?: (source: SourceFil, e: unknown) => void,
): Promise<Fil> {
  const fils = await Promise.all(
    submissionIds
      .slice(0, MAX_DEMANDES_DU_FIL)
      .map((id) => lireFilConversation(id, options, onErreur)),
  );
  return reunirFils(fils);
}
