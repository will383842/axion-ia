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
import { lireFileAppels } from "@/server/equipe/demandes/file-appels";
import {
  CLES_EQUIPE,
  interrupteurEquipeActif,
  lireInterrupteursEquipe,
} from "@/server/equipe/interrupteurs";

type Db = Pick<
  typeof prisma,
  | "teamMemberDemande"
  | "emailLog"
  | "siteSetting"
  | "submission"
  | "teamMember"
  | "teamMemberDemandeAppel"
  | "presentationEntreprise"
  | "apporteurReseau"
>;

export interface CompteDemandes {
  maintenant: number;
  nonRecontactes: number;
}

const ZERO: CompteDemandes = { maintenant: 0, nonRecontactes: 0 };

/** `propagerPanne` : un écran qui doit dire « indisponible » reçoit l'erreur au lieu d'un zéro. */
export interface OptionsCompte {
  propagerPanne?: boolean;
}

export async function compterDemandesARappeler(
  maintenant: Date,
  db: Db = prisma,
  options: OptionsCompte = {},
): Promise<CompteDemandes> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return ZERO;
  try {
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.fenetreRappel, db))) {
      return {
        maintenant: await compterPastilleDemandes(maintenant, db as never, options),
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
  } catch (e) {
    if (options.propagerPanne) throw e;
    return ZERO;
  }
}

/** Durée de vie du compte de la file d'appels pour la pastille : la lecture complète n'est pas refaite à chaque affichage. */
export const DUREE_CACHE_PASTILLE_APPELS_MS = 30_000;
let cacheAppels: { at: number; valeur: CompteDemandes } | null = null;

/** Vide le cache de la pastille (tests). */
export function viderCachePastilleAppels(): void {
  cacheAppels = null;
}

async function compteFileAppelsEnCache(maintenant: Date, db: Db): Promise<CompteDemandes> {
  const t = maintenant.getTime();
  if (cacheAppels && Math.abs(t - cacheAppels.at) < DUREE_CACHE_PASTILLE_APPELS_MS)
    return cacheAppels.valeur;
  const f = await lireFileAppels(maintenant, db as never);
  const valeur = { maintenant: f.nombreAAppeler, nonRecontactes: f.nombreDepasses };
  cacheAppels = { at: t, valeur };
  return valeur;
}

/**
 * Pastille du menu : demandes à rappeler (fenêtre) + demandes que la Société doit traiter (offres caduques et demandes acceptées).
 * Interrupteur `equipe.garde_demandes` éteint : le second terme vaut zéro, sans lecture.
 */
export async function compterDemandesNav(
  maintenant: Date,
  db: Db = prisma,
  options: OptionsCompte = {},
): Promise<CompteDemandes> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return ZERO;
  // Une seule lecture d'interrupteurs, comme avant : `console_appels` y est ajouté. Allumé, la pastille compte les
  // cartes de la section « À appeler maintenant » de l'écran (même lecture, même règle, demandes de test exclues).
  let etats;
  try {
    etats = await lireInterrupteursEquipe(
      [CLES_EQUIPE.consoleAppels, CLES_EQUIPE.gardeDemandes],
      db,
    );
  } catch {
    return compterDemandesARappeler(maintenant, db, options);
  }
  if (etats[CLES_EQUIPE.consoleAppels].actif) {
    try {
      return await compteFileAppelsEnCache(maintenant, db);
    } catch (e) {
      // L'ancien calcul rend un autre nombre : l'écran qui sait dire « indisponible » le dit.
      if (options.propagerPanne) throw e;
      return compterDemandesARappeler(maintenant, db, options);
    }
  }
  // Calcul de `base` hors de tout `try` : un échec plus bas ne le rejoue pas (`compterDemandesARappeler` se protège seul).
  const base = await compterDemandesARappeler(maintenant, db, options);
  if (!etats[CLES_EQUIPE.gardeDemandes].actif) return base;
  try {
    const g = await compterGardesAFaire(db);
    return {
      maintenant: base.maintenant + g.aAppeler,
      nonRecontactes: base.nonRecontactes + g.aAppeler,
    };
  } catch (e) {
    if (options.propagerPanne) throw e;
    return base;
  }
}
