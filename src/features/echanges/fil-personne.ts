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
  LIMITE_ENVOYES_PAR_FIL,
  lireEnvoyesZoho,
  lireFilConversation,
  type LigneEnvoyeeZoho,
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

/** Ce qu'on lit d'un coup pour toutes les demandes d'une même adresse (le plus ancien d'abord). */
const LIMITE_LECTURE_PARTAGEE = LIMITE_ENVOYES_PAR_FIL * MAX_DEMANDES_DU_FIL;

/**
 * Une seule lecture des e-mails Zoho par empreinte pour tout le fil (L6 bis). Chaque demande en
 * tire ses lignes (depuis sa date, au plus `LIMITE_ENVOYES_PAR_FIL`). Si la lecture partagée a
 * atteint son plafond, elle peut avoir coupé des lignes récentes : la demande relit alors seule.
 */
export function lectureEnvoyesPartagee(): NonNullable<OptionsFil["lireEnvoyes"]> {
  const lectures = new Map<string, Promise<LigneEnvoyeeZoho[]>>();
  return async (hash, depuis) => {
    let lecture = lectures.get(hash);
    if (!lecture) {
      lecture = lireEnvoyesZoho(hash, null, LIMITE_LECTURE_PARTAGEE);
      lectures.set(hash, lecture);
    }
    const toutes = await lecture;
    const siennes = toutes.filter((l) => l.envoyeLe >= depuis);
    if (toutes.length >= LIMITE_LECTURE_PARTAGEE && siennes.length < LIMITE_ENVOYES_PAR_FIL) {
      return lireEnvoyesZoho(hash, depuis);
    }
    return siennes.slice(0, LIMITE_ENVOYES_PAR_FIL);
  };
}

export async function lireFilPersonne(
  submissionIds: readonly string[],
  options: OptionsFil,
  onErreur?: (source: SourceFil, e: unknown) => void,
): Promise<Fil> {
  const partagee = lectureEnvoyesPartagee();
  const fils = await Promise.all(
    submissionIds
      .slice(0, MAX_DEMANDES_DU_FIL)
      .map((id) => lireFilConversation(id, { lireEnvoyes: partagee, ...options }, onErreur)),
  );
  return reunirFils(fils);
}
