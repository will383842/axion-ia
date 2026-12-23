// RAPPELS DE L'E-MAIL « APRÈS NOTRE ÉCHANGE » — la règle, en module PUR (2026-12-08).
//
// Décision de Williams : après l'e-mail envoyé à la main, deux rappels SANS pièce jointe, à J+3 puis
// J+5, et plus rien. Ils partent même si la fiche est « non retenu » ou « sans suite » (la personne
// a été invitée à la main : ce classement ne la désinscrit pas). Ils s'arrêtent si le contrat est
// demandé, si un dossier est ouvert, si la fiche est mise en corbeille, ARCHIVÉE APRÈS l'envoi,
// si l'adresse a rebondi, si la personne s'est opposée, si l'adresse est interdite ou effacée.
//
// Ce module ne lit rien, n'écrit rien : il décide à partir d'un état déjà lu. La lecture et
// l'enfilage vivent dans `features/commercial-application/relances-apres-echange.ts`, appelé par le
// passage quotidien du réseau d'apporteurs.
//
// ⚠️ Module du graphe du worker : PUR, aucun import.

/** Nom du gabarit (même nom que le premier envoi, variante `rappel`). */
export const GABARIT_APRES_ECHANGE = "apporteur-apres-echange" as const;

/** Jours après le premier envoi : rappel 1 à J+3, rappel 2 à J+5. */
export const RAPPEL_APRES_ECHANGE_JOURS = [3, 5] as const;
/** Au-delà, on se tait : un « je reviens vers vous » dix jours après ne rappelle plus rien. */
export const RAPPEL_APRES_ECHANGE_FIN_JOURS = 10;

/** Préfixe de la clé d'envoi d'un rappel : ces envois ne sont JAMAIS l'origine d'un délai. */
export const PREFIXE_JOB_RAPPEL_APRES_ECHANGE = "apporteur-apres-echange-rappel-";

const JOUR_MS = 86_400_000;

/**
 * Quel rappel est dû, d'après l'âge du premier envoi ? 1 sur [J+3, J+5[, 2 sur [J+5, J+10[, `null`
 * avant J+3 et à partir de J+10. Si J+3 a été raté et que J+5 est atteint, SEUL le 2 est dû.
 */
export function rappelDu(envoyeLe: Date, maintenant: Date): 1 | 2 | null {
  const jours = (maintenant.getTime() - envoyeLe.getTime()) / JOUR_MS;
  if (jours < RAPPEL_APRES_ECHANGE_JOURS[0] || jours >= RAPPEL_APRES_ECHANGE_FIN_JOURS) return null;
  return jours >= RAPPEL_APRES_ECHANGE_JOURS[1] ? 2 : 1;
}

/** Ce qui, une fois lu, suffit à décider d'arrêter. « Non retenu » et « sans suite » n'y sont PAS. */
export interface EtatRelanceApresEchange {
  /** Le candidat a cliqué le bouton (`details.contratDemande`). */
  readonly contratDemande: boolean;
  /** Un dossier d'apporteur existe : le contrat est parti ou le dossier est ouvert. */
  readonly dossierOuvert: boolean;
  /** La fiche est dans la corbeille. */
  readonly corbeille: boolean;
  /** Date d'archivage de la fiche, ou `null`. Seul un archivage POSTÉRIEUR à l'envoi arrête. */
  readonly archiveeLe: Date | null;
  /** L'adresse a rebondi (rebond dur). */
  readonly rebond: boolean;
  /** La personne s'est opposée à recevoir nos messages (ou est désabonnée). */
  readonly oppose: boolean;
  /** L'adresse est interdite. */
  readonly interdit: boolean;
  /** La fiche est effacée (art. 17) ou n'a plus d'adresse lisible. */
  readonly efface: boolean;
}

export type MotifSansRelance =
  | "contrat-demande"
  | "dossier"
  | "corbeille"
  | "archive"
  | "rebond"
  | "oppose"
  | "interdit"
  | "efface";

/** Le motif qui arrête les rappels, ou `null` s'il faut relancer. Pure. */
export function motifSansRelance(
  etat: EtatRelanceApresEchange,
  envoyeLe: Date,
): MotifSansRelance | null {
  if (etat.efface) return "efface";
  if (etat.corbeille) return "corbeille";
  if (etat.contratDemande) return "contrat-demande";
  if (etat.dossierOuvert) return "dossier";
  if (etat.archiveeLe !== null && etat.archiveeLe.getTime() > envoyeLe.getTime()) return "archive";
  if (etat.rebond) return "rebond";
  if (etat.oppose) return "oppose";
  if (etat.interdit) return "interdit";
  return null;
}

/**
 * Identifiant du job BullMQ d'un rappel : `<préfixe><empreinte>-<id du journal du premier envoi>-j3|j5`.
 * DÉTERMINISTE : un passage rejoué ne pose pas un second job. Il porte l'identifiant du journal du
 * PREMIER envoi, jamais celui d'un rappel : l'horloge n'est jamais relancée par un rappel.
 * L'empreinte, jamais l'adresse ; aucun « : » (séparateur BullMQ).
 */
export function jobIdRappelApresEchange(
  empreinte: string,
  idJournalOrigine: string,
  rappel: 1 | 2,
): string {
  return `${PREFIXE_JOB_RAPPEL_APRES_ECHANGE}${empreinte}-${idJournalOrigine}-j${RAPPEL_APRES_ECHANGE_JOURS[rappel - 1]}`.replace(
    /:/g,
    "-",
  );
}
