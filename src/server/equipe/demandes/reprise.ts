// DEM-1c : à l'échéance de la fenêtre de rappel, Axion-IA.com reprend la main.
//
// Passage périodique (toutes les 5 minutes), lancé par le worker. Il INSCRIT seulement la reprise
// (`repriseAt`, un événement) : l'état affiché à l'écran se calcule des dates et ne l'attend pas.
// Idempotent : chaque écriture est conditionnée par `repriseAt: null` (et aucun rappel posé) ;
// l'événement n'est écrit que si l'écriture a changé une ligne.
// Ne fait jamais : aucun e-mail, aucun message, aucune alerte.
// Sans `server-only` ni import de Next : tourne dans le worker.

import { HORS_REGIME_APPEL } from "@/features/apporteurs-reseau/option-appel";
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

/** Préfixe du jobId de l'e-mail #7 (`<préfixe><id de la demande>`). */
export const JOB_ID_DEMANDE_VIA_PAGE = "apporteur-demande-via-page-";

const LOT = 200;

type Db = Pick<typeof prisma, "teamMemberDemande" | "emailLog" | "teamMemberEvent"> &
  Partial<Pick<typeof prisma, "siteSetting">>;

export interface ResultatReprise {
  reprises: number;
}

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

async function inscrire(
  db: Db,
  ligne: { id: string; memberId: string },
  repriseAt: Date,
  motif: "echeance" | "email_non_remis",
): Promise<boolean> {
  const n = await db.teamMemberDemande.updateMany({
    where: {
      id: ligne.id,
      repriseAt: null,
      rappelPersonneAt: null,
      rappelAxionAt: null,
      ...HORS_REGIME_APPEL,
    },
    data: { repriseAt, repriseMotif: motif, reprisePar: "systeme" },
  });
  if (n.count !== 1) return false;
  try {
    await db.teamMemberEvent.create({
      data: {
        memberId: ligne.memberId,
        action: "demande.reprise",
        actor: "systeme",
        details: { demandeId: ligne.id, motif },
      },
    });
  } catch {
    // La trace manque, la reprise est écrite : on ne défait rien.
  }
  return true;
}

export async function passerRepriseDemandes(
  maintenant: Date,
  db: Db = prisma,
): Promise<ResultatReprise> {
  let reprises = 0;
  try {
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.fenetreRappel, db as typeof prisma))) {
      return { reprises: 0 };
    }

    // Deux horloges, jamais sur la même demande : ici la fenêtre INTERNE de 240 min ouvrées (`fenetreRappelFinAt`,
    // posée seulement hors régime garde, cf. `informer.ts`). Une demande sous régime garde n'a PAS de fenêtre écrite
    // (nulle, donc exclue du filtre `lte`) : la Société ne la reprend qu'à l'heure limite de l'offre (18 h / 11 h),
    // par `passerGardes` (motif `garde_echue`).
    // 1. Échéances passées : la reprise date de la fin de fenêtre, pas de l'heure du passage.
    const echues = await db.teamMemberDemande.findMany({
      where: {
        fenetreRappelFinAt: { lte: maintenant },
        repriseAt: null,
        rappelPersonneAt: null,
        rappelAxionAt: null,
        ...HORS_REGIME_APPEL,
      },
      select: { id: true, memberId: true, fenetreRappelFinAt: true },
      take: LOT,
    });
    for (const l of echues) {
      if (!l.fenetreRappelFinAt) continue;
      if (await inscrire(db, l, l.fenetreRappelFinAt, "echeance")) reprises += 1;
    }

    // 2. E-mail #7 rebondi ou en échec définitif pendant la fenêtre.
    const ouvertes = await db.teamMemberDemande.findMany({
      where: {
        fenetreRappelFinAt: { gt: maintenant },
        repriseAt: null,
        rappelPersonneAt: null,
        rappelAxionAt: null,
        ...HORS_REGIME_APPEL,
      },
      select: { id: true, memberId: true },
      take: LOT,
    });
    if (ouvertes.length > 0) {
      const logs = await db.emailLog.findMany({
        where: {
          jobId: { in: ouvertes.map((o) => `${JOB_ID_DEMANDE_VIA_PAGE}${o.id}`) },
          OR: [{ bouncedAt: { not: null } }, { status: { in: ["bounced", "failed"] } }],
        },
        select: { jobId: true },
      });
      const nonRemis = new Set(logs.map((x) => x.jobId));
      for (const l of ouvertes) {
        if (!nonRemis.has(`${JOB_ID_DEMANDE_VIA_PAGE}${l.id}`)) continue;
        if (await inscrire(db, l, maintenant, "email_non_remis")) reprises += 1;
      }
    }
    return { reprises };
  } catch (e) {
    // Worker en avance sur la migration : table ou colonne absente. Sortie sans bruit.
    if (codeAbsent(e)) return { reprises: 0 };
    throw e;
  }
}
