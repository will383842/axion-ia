/**
 * Nombre pour l'entrée de menu « Demandes reçues ». Une lecture des demandes ouvertes (500 au
 * plus), puis `etatRappel` sur chacune : le même calcul que l'écran. Base stub, table absente ou
 * erreur → zéro. Interrupteur éteint : règle #12 de l'ancienne liste (rappel vide, 18 h passées).
 */
import { etatRappel, type LigneRappel, type MotifReprise } from "@/lib/equipe/etat-rappel";
import { prisma } from "@/lib/prisma";
import { compterGardesAFaire } from "@/server/equipe/demandes/suivi-garde";
import { compterPastilleDemandes } from "@/server/equipe/demandes/console";
import { JOB_ID_DEMANDE_VIA_PAGE } from "@/server/equipe/demandes/reprise";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

type Db = Pick<typeof prisma, "teamMemberDemande" | "emailLog" | "siteSetting" | "submission">;

export interface CompteDemandes {
  maintenant: number;
  nonRecontactes: number;
}

const ZERO: CompteDemandes = { maintenant: 0, nonRecontactes: 0 };

export async function compterDemandesARappeler(
  maintenant: Date,
  db: Db = prisma,
): Promise<CompteDemandes> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return ZERO;
  try {
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.fenetreRappel, db))) {
      return {
        maintenant: await compterPastilleDemandes(maintenant, db as never),
        nonRecontactes: 0,
      };
    }
    const lignes = await db.teamMemberDemande.findMany({
      where: {
        rappelAxionAt: null,
        rappelPersonneAt: null,
        issue: "en_cours",
        calendlyEventId: null,
        relancesMotif: null,
      },
      select: {
        id: true,
        informe: true,
        creeAt: true,
        transmiseAt: true,
        fenetreRappelFinAt: true,
        rappelPersonneAt: true,
        repriseAt: true,
        repriseMotif: true,
        rappelAxionAt: true,
        rappelAxionIssue: true,
        relance1At: true,
        relance2At: true,
        relancesMotif: true,
        calendlyEventId: true,
        issue: true,
        regime: true,
        appelPrisAt: true,
        appelJusquAt: true,
        appelEtat: true,
        gardeJusquAt: true,
      },
      orderBy: { creeAt: "desc" },
      take: 500,
    });
    if (lignes.length === 0) return ZERO;
    const logs = await db.emailLog.findMany({
      where: {
        jobId: { in: lignes.map((l) => `${JOB_ID_DEMANDE_VIA_PAGE}${l.id}`) },
        OR: [{ bouncedAt: { not: null } }, { status: { in: ["bounced", "failed"] } }],
      },
      select: { jobId: true },
    });
    const nonRemis = new Set(logs.map((x) => x.jobId));
    let aRappeler = 0;
    let nonRecontactes = 0;
    for (const l of lignes) {
      const ligne: LigneRappel = {
        ...l,
        repriseMotif: l.repriseMotif as MotifReprise | null,
        rappelAxionIssue: l.rappelAxionIssue as LigneRappel["rappelAxionIssue"],
      };
      const e = etatRappel(
        ligne,
        { emailNonRemis: nonRemis.has(`${JOB_ID_DEMANDE_VIA_PAGE}${l.id}`), prenom: "" },
        maintenant,
      );
      if (e.phase === "axion_maintenant") aRappeler += 1;
      else if (e.phase === "alerte") {
        aRappeler += 1;
        nonRecontactes += 1;
      }
    }
    return { maintenant: aRappeler, nonRecontactes };
  } catch {
    return ZERO;
  }
}

/**
 * Pastille du menu : demandes à rappeler (fenêtre) + demandes que la Société doit traiter (offres caduques et demandes acceptées).
 * Interrupteur `equipe.garde_demandes` éteint : le second terme vaut zéro, sans lecture.
 */
export async function compterDemandesNav(
  maintenant: Date,
  db: Db = prisma,
): Promise<CompteDemandes> {
  const base = await compterDemandesARappeler(maintenant, db);
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return base;
  try {
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.gardeDemandes, db))) return base;
    const g = await compterGardesAFaire(db);
    return {
      maintenant: base.maintenant + g.aAppeler,
      nonRecontactes: base.nonRecontactes + g.aAppeler,
    };
  } catch {
    return base;
  }
}
