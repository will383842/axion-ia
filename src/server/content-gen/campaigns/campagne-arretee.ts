/**
 * Campagne ARRÊTÉE : en pause, annulée, ou archivée (`archivedAt`).
 * Ses articles ne sont ni remis en file ni écrits tant qu'elle le reste. Une campagne `completed`
 * n'est PAS arrêtée : ses derniers articles en file restent à écrire.
 *
 * En PAUSE (ni annulée ni archivée) : la console refuse la relance, la demande de modifications et
 * la régénération, en disant de reprendre la campagne d'abord. « Publier quand même » reste possible.
 *
 * Campagne FERMÉE : annulée ou archivée. Elle n'écrit plus RIEN. La console refuse la relance, la
 * demande de modifications, et détache la régénération d'un article publié ; le worker rend à la
 * relecture un article déjà écrit, et clôt les autres (`cancelled`, motif).
 *
 * L'archive est RÉVERSIBLE : tant qu'elle dure, la campagne est fermée, même si l'archivage l'a
 * aussi mise en pause. Désarchiver rouvre tous les gestes. Les jobs que le worker n'a pas encore
 * reçus sont restés en attente et repartent à la reprise ; ceux qu'il a clos se relancent à la
 * main ; aucun texte n'est effacé.
 */
import type { Prisma, PrismaClient } from "../../../../prisma/generated/client";

const STATUTS_ARRETES = ["paused", "cancelled"] as const;

/** Filtre Prisma : les jobs sans campagne, ou d'une campagne qui n'est pas arrêtée. */
export const JOB_HORS_CAMPAGNE_ARRETEE = {
  OR: [
    { campaignId: null },
    { campaign: { is: { status: { notIn: [...STATUTS_ARRETES] }, archivedAt: null } } },
  ],
} satisfies Prisma.ContentGenJobWhereInput;

/** Filtre Prisma : les jobs d'une campagne fermée. */
export const JOB_DE_CAMPAGNE_FERMEE = {
  campaign: { is: { OR: [{ status: "cancelled" }, { archivedAt: { not: null } }] } },
} satisfies Prisma.ContentGenJobWhereInput;

/** Filtre Prisma : les jobs d'une campagne en pause (ni annulée ni archivée). */
export const JOB_DE_CAMPAGNE_EN_PAUSE = {
  campaign: { is: { status: "paused", archivedAt: null } },
} satisfies Prisma.ContentGenJobWhereInput;

/**
 * Jobs d'une campagne SUPPRIMÉE, parmi ceux de `where` : la suppression les a détachés (campagne
 * nulle), seul `campaignName` dans leur charge le dit. Rien d'automatique ne dépense pour eux, ni
 * « Relancer tous les échecs » ; la relance à l'unité reste possible. Une régénération d'article
 * publié (`refreshArticleId`) a été demandée à la main : elle n'en fait pas partie.
 * À écarter DANS la requête (`id notIn`), sinon ils remplissent la fenêtre de lecture.
 */
export async function idsJobsCampagneSupprimee(
  db: Pick<PrismaClient, "contentGenJob">,
  where: Prisma.ContentGenJobWhereInput,
): Promise<string[]> {
  const detaches = await db.contentGenJob.findMany({
    where: {
      ...where,
      campaignId: null,
      inputPayload: { path: ["campaignName"], string_starts_with: "" },
    },
    select: { id: true, inputPayload: true },
  });
  return detaches
    .filter((j) => {
      const p = j.inputPayload as { campaignName?: unknown; refreshArticleId?: unknown } | null;
      return typeof p?.campaignName === "string" && !p.refreshArticleId;
    })
    .map((j) => j.id);
}

type EtatCampagne = { status: string; archivedAt: Date | null };

export function campagneArretee(c: EtatCampagne): boolean {
  return c.archivedAt != null || (STATUTS_ARRETES as ReadonlyArray<string>).includes(c.status);
}

export function campagneFermee(c: EtatCampagne | null | undefined): boolean {
  return c != null && (c.status === "cancelled" || c.archivedAt != null);
}

/** Refus affiché à l'écran : rien n'a été écrit ni effacé. */
export const MESSAGE_CAMPAGNE_FERMEE =
  "La campagne de cet article est annulée ou archivée. Elle n'écrit plus rien. Rien n'a été modifié.";

/** Refus pendant une pause : rien n'a été écrit ni effacé. */
export const MESSAGE_CAMPAGNE_EN_PAUSE =
  "La campagne de cet article est en pause. Reprenez d'abord la campagne. Rien n'a été modifié.";

/** `errorMessage` d'un job clos ou rendu à la relecture parce que sa campagne est fermée. */
export const MOTIF_CAMPAGNE_FERMEE = "campagne_fermee : campagne annulée ou archivée";

/**
 * `errorMessage` d'un job mis en attente parce que sa campagne est arrêtée (posé à la mise en pause
 * et par le worker). Ce n’est pas un échec : à la reprise, un seul essai compte (plafond du jour).
 */
export const MOTIF_CAMPAGNE_ARRETEE = "campagne_arretee : en attente de la reprise de la campagne";

/** Préfixe d'un report (`report_plafond_…`) : il protège le job et ne doit pas être effacé. */
export const PREFIXE_REPORT = "report_";
export const SEPARATEUR_MOTIF = " | ";

export function porteMotifArret(message: string | null | undefined): boolean {
  return message?.includes(MOTIF_CAMPAGNE_ARRETEE) === true;
}

/** Message d'un job mis en attente : le motif, précédé du report en cours s'il y en a un. */
export function avecMotifArret(ancien: string | null | undefined): string {
  if (!ancien?.startsWith(PREFIXE_REPORT)) return MOTIF_CAMPAGNE_ARRETEE;
  return porteMotifArret(ancien) ? ancien : `${ancien}${SEPARATEUR_MOTIF}${MOTIF_CAMPAGNE_ARRETEE}`;
}

/** Message à la remise en file : seul le report survit au motif d'arrêt. */
export function sansMotifArret(message: string | null | undefined): string | null {
  if (!message?.startsWith(PREFIXE_REPORT)) return null;
  return message.replace(`${SEPARATEUR_MOTIF}${MOTIF_CAMPAGNE_ARRETEE}`, "");
}
