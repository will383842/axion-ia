// [E9b] Ouverture réelle de la fenêtre de 10 jours d'une demande venue d'une page.
//
// La fenêtre part de l'ENVOI EFFECTIF de l'e-mail #7 (`EmailLog.sentAt`), jamais de sa mise en
// file : seul ce dernier compte. Passage lancé au début de `passerRelancesDemandesPages` (worker).
// Aucun e-mail, aucune écriture ailleurs que `transmiseAt` / `fenetreFinAt` de la demande.
// Interrupteur `equipe.fenetre_declaration_page` éteint : aucune NOUVELLE fenêtre ; il ne ferme
// jamais une fenêtre déjà ouverte (contrat signé). Sans `server-only` ni import de Next.

import { prisma } from "@/lib/prisma";
import { finFenetrePage } from "@/features/apporteurs-reseau/regle-attribution";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { JOB_ID_DEMANDE_VIA_PAGE } from "./reprise";

const LOT = 200;
/** Au-delà, l'e-mail encore en attente n'ouvre plus de fenêtre (journal, puis arrêt). */
export const DELAI_ATTENTE_EMAIL_MS = 72 * 3_600_000;
/** Les demandes plus anciennes ne sont plus relues : une fenêtre dure 10 jours. */
const ANCIENNETE_MAX_MS = 30 * 86_400_000;

type Db = Pick<
  typeof prisma,
  "teamMemberDemande" | "emailLog" | "teamMemberEvent" | "apporteurResiliation"
>;

export interface ResultatOuvertureFenetres {
  ouvertes: number;
  nonOuvertes: number;
}

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

async function finDuContrat(db: Db, apporteurId: string): Promise<Date | null> {
  try {
    const r = await db.apporteurResiliation.findUnique({
      where: { apporteurId },
      select: { effetLe: true, executeeAt: true },
    });
    // Résiliation notifiée : sa prise d'effet borne la fenêtre. Déjà exécutée : la fin est passée.
    return r ? r.effetLe : null;
  } catch (e) {
    if (codeAbsent(e)) return null;
    throw e;
  }
}

export async function ouvrirFenetresPages(
  maintenant: Date,
  db: Db = prisma,
): Promise<ResultatOuvertureFenetres> {
  const resultat: ResultatOuvertureFenetres = { ouvertes: 0, nonOuvertes: 0 };
  try {
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.fenetreDeclarationPage))) return resultat;

    const demandes = await db.teamMemberDemande.findMany({
      where: {
        informe: "avec_coordonnees",
        avenantPageId: { not: null },
        fenetreFinAt: null,
        fenetreRetireeAt: null,
        transmiseAt: { not: null },
        apporteurId: { not: null },
        creeAt: { gte: new Date(maintenant.getTime() - ANCIENNETE_MAX_MS) },
      },
      select: { id: true, memberId: true, apporteurId: true, creeAt: true },
      orderBy: { creeAt: "desc" },
      take: LOT,
    });

    for (const d of demandes) {
      if (!d.apporteurId) continue;
      const logs = await db.emailLog.findMany({
        where: { jobId: `${JOB_ID_DEMANDE_VIA_PAGE}${d.id}` },
        orderBy: { createdAt: "asc" },
        select: { status: true, sentAt: true, createdAt: true, bouncedAt: true },
      });
      const remis = logs
        .filter((l) => l.status === "sent" && l.bouncedAt === null)
        .map((l) => l.sentAt ?? l.createdAt)
        .sort((a, b) => a.getTime() - b.getTime());

      if (remis.length === 0) {
        const echec = logs.some(
          (l) => l.status === "failed" || l.status === "bounced" || l.status === "cancelled",
        );
        const attenteTropLongue =
          logs.length > 0 &&
          logs.every((l) => l.status === "pending") &&
          maintenant.getTime() - d.creeAt.getTime() > DELAI_ATTENTE_EMAIL_MS;
        if (echec || attenteTropLongue || logs.length === 0) {
          // Rien à écrire : pas de fenêtre. Un seul journal sans donnée personnelle.
          if (echec || attenteTropLongue)
            console.warn("[equipe-fenetre] fenêtre non ouverte : e-mail non remis", {
              demandeId: d.id,
            });
          resultat.nonOuvertes += 1;
        }
        // `pending` récent : rien, passage suivant.
        continue;
      }

      const transmiseAt = remis[0]!;
      const finContratAt = await finDuContrat(db, d.apporteurId);
      // Aucune fenêtre ne s'ouvre à ou après la prise d'effet de la résiliation.
      if (finContratAt && finContratAt.getTime() <= transmiseAt.getTime()) {
        resultat.nonOuvertes += 1;
        continue;
      }
      const finAt = finFenetrePage(transmiseAt, finContratAt);
      const n = await db.teamMemberDemande.updateMany({
        where: { id: d.id, fenetreFinAt: null, fenetreRetireeAt: null },
        data: { transmiseAt, fenetreFinAt: finAt },
      });
      if (n.count !== 1) continue;
      resultat.ouvertes += 1;
      if (logs.some((l) => l.status === "sent" && l.bouncedAt !== null))
        console.warn("[equipe-fenetre] e-mail rebondi après ouverture", { demandeId: d.id });
      try {
        await db.teamMemberEvent.create({
          data: {
            memberId: d.memberId,
            action: "demande.fenetre_ouverte",
            actor: "systeme",
            details: { demandeId: d.id },
          },
        });
      } catch {
        // La trace manque, la fenêtre est écrite : on ne défait rien.
      }
    }
    return resultat;
  } catch (e) {
    if (codeAbsent(e)) return resultat;
    throw e;
  }
}
