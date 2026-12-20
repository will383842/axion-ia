/**
 * « Qui appelle ? » d'UNE demande : lit la ligne et rend la phrase de `qui-appelle.ts`, ou `null` quand le régime d'appel est
 * éteint pour cette demande (aucune ligne, texte inchangé).
 *
 * CRITÈRE « ÉTEINT » : il se lit sur le RÉGIME de la ligne, pas sur l'interrupteur `equipe.garde_demandes`. Le régime
 * « appel_v4 » n'est écrit qu'à la réception, quand l'interrupteur est allumé ; une demande créée sous ce régime garde donc
 * son déroulement d'appel (rappels, bascule, e-mails) même si l'interrupteur est éteint ensuite, et la ligne continue de
 * dire ce qui se passe réellement pour elle. Relire l'interrupteur ici ferait disparaître la ligne d'une demande
 * encore en cours : choix voulu. Les demandes créées interrupteur éteint n'ont pas de régime : aucune ligne.
 *
 * Règle de prudence : tout ce qui n'est pas clairement établi donne « à vérifier dans la fiche » (jamais une phrase qui
 * laisserait croire qu'on peut, ou qu'on ne peut pas, appeler). Une lecture en échec aussi.
 *
 * Branché aujourd'hui sur : la copie interne d'une nouvelle demande, et la fiche de la demande dans la console.
 */
import { prisma } from "@/lib/prisma";
import { REGIME_APPEL_V4 } from "@/features/apporteurs-reseau/option-appel";
import { MOTIF_OCCUPEE_A_LA_RECEPTION } from "./garde-repository";
import { A_VERIFIER, ligneQuiAppelle, type IssueQuiAppelle } from "./qui-appelle";

export interface LigneQuiAppelleLue {
  regime: string | null;
  informe: string;
  apporteurId: string | null;
  appelEtat: string | null;
  appelJusquAt: Date | null;
  gardeJusquAt: Date | null;
  repriseAt: Date | null;
  repriseMotif: string | null;
}

/** L'issue lue dans la ligne. `prenom` : celui du collaborateur de la page. Pur. */
export function issueQuiAppelle(l: LigneQuiAppelleLue, prenom: string | null): IssueQuiAppelle {
  if (l.regime !== REGIME_APPEL_V4) return { cas: "eteint" };
  if (l.repriseAt !== null) {
    if (
      l.informe === "sans_coordonnees_deja_suivie" ||
      l.repriseMotif === MOTIF_OCCUPEE_A_LA_RECEPTION
    ) {
      return { cas: "axion_deja_suivie" };
    }
    if (l.informe === "non_envoye_pause") return { cas: "axion_pause", prenom };
    return { cas: "echec" };
  }
  if (l.informe !== "avec_coordonnees" || l.apporteurId === null || !prenom)
    return { cas: "echec" };
  // Sans option posée, l'heure limite est celle de l'offre ; sinon celle de l'option ou de l'essai.
  const limite = l.appelEtat === null ? l.gardeJusquAt : l.appelJusquAt;
  if (limite === null) return { cas: "echec" };
  return { cas: "collaborateur", prenom, limite };
}

/** La phrase d'une ligne déjà lue (pur). */
export function phraseQuiAppelle(
  l: LigneQuiAppelleLue,
  prenom: string | null,
  maintenant: Date,
): string | null {
  return ligneQuiAppelle(issueQuiAppelle(l, prenom), maintenant);
}

const SELECTION = {
  regime: true,
  informe: true,
  apporteurId: true,
  appelEtat: true,
  appelJusquAt: true,
  gardeJusquAt: true,
  repriseAt: true,
  repriseMotif: true,
  memberId: true,
} as const;

/**
 * La phrase de la demande liée à une demande envoyée (`Submission`), ou `null` (régime éteint, ou aucune ligne : une
 * demande qui ne vient pas d'une page de collaborateur). Ne lève jamais : une lecture en échec donne « à vérifier ».
 */
export async function lireQuiAppelleDeLaDemande(
  submissionId: string,
  maintenant: Date = new Date(),
  db: Pick<typeof prisma, "teamMemberDemande" | "teamMember"> = prisma,
): Promise<string | null> {
  try {
    const l = await db.teamMemberDemande.findUnique({
      where: { submissionId },
      select: SELECTION,
    });
    if (!l) return null;
    if (l.regime !== REGIME_APPEL_V4) return null;
    const m = await db.teamMember.findUnique({
      where: { id: l.memberId },
      select: { firstName: true },
    });
    return phraseQuiAppelle(l, m?.firstName ?? null, maintenant);
  } catch {
    return A_VERIFIER;
  }
}
