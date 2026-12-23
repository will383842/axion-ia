/**
 * Lancer l'examen d'une page avant mise en ligne. Module neutre : il ne fait que poser une ligne
 * `team_page_examens` puis une tâche `examiner` sur la file `equipe-textes` ; le travail est fait par le worker.
 * Ne lève jamais : « C'est bon pour moi » ne doit jamais dépendre de l'examen.
 *
 * Éteint (`equipe.examen_pages`) : aucune ligne, aucune tâche.
 */
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { debutDuMoisParis } from "@/server/equipe/textes/plafonds";
import { equipeTextesQueue } from "@/server/queue/queues";
import { EXAMEN_PERIME_APRES_MIN, EXAMENS_AUTO_PAR_FICHE_ET_MOIS } from "./bornes";

export type DeclencheurExamen = "a_valider" | "console";

export type ResultatDemandeExamen =
  | { ok: true; id: string }
  | {
      ok: false;
      motif: "eteint" | "deja_en_cours" | "mise_en_forme_en_cours" | "limite" | "indisponible";
    };

type Db = Pick<typeof prisma, "teamPageExamen" | "teamPageAmelioration">;

function isStubDatabase(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") ?? false;
}

/** Origines des lignes de coût de l'examen lui-même : elles ne comptent pas comme une mise en forme. */
const ORIGINES_EXAMEN = ["examen", "examen_reprise"];

export async function demanderExamen(
  e: {
    memberId: string;
    declencheur: DeclencheurExamen;
    /** `systeme` ou identifiant d'administrateur, jamais un nom. */
    demandePar: "systeme" | (string & {});
  },
  deps: {
    db?: Db;
    actif?: () => Promise<boolean>;
    maintenant?: () => Date;
  } = {},
): Promise<ResultatDemandeExamen> {
  if (isStubDatabase()) return { ok: false, motif: "indisponible" };
  const db = deps.db ?? prisma;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  try {
    const actif = deps.actif ?? (() => interrupteurEquipeActif(CLES_EQUIPE.examenPages));
    if (!(await actif())) return { ok: false, motif: "eteint" };

    // Un examen déjà demandé (ou commencé depuis peu) bloque le suivant : double clic, double envoi.
    const depuis = new Date(maintenant.getTime() - EXAMEN_PERIME_APRES_MIN * 60 * 1000);
    const enCours = await db.teamPageExamen.findFirst({
      where: {
        memberId: e.memberId,
        etat: { in: ["en_attente", "en_cours"] },
        creeLe: { gte: depuis },
      },
      select: { id: true },
    });
    if (enCours) return { ok: false, motif: "deja_en_cours" };

    // Le texte ne doit pas bouger sous l'examen : pas d'examen pendant une mise en forme.
    const miseEnForme = await db.teamPageAmelioration.findFirst({
      where: {
        memberId: e.memberId,
        nature: "amelioration",
        etat: { in: ["en_attente", "en_cours"] },
        origineDemande: { notIn: ORIGINES_EXAMEN },
        creeLe: { gte: depuis },
      },
      select: { id: true },
    });
    if (miseEnForme) return { ok: false, motif: "mise_en_forme_en_cours" };

    // Un passage « à valider » répété ne vide pas le plafond : au-delà, seule la console relance.
    if (e.declencheur === "a_valider") {
      const nombre = await db.teamPageExamen.count({
        where: {
          memberId: e.memberId,
          declencheur: "a_valider",
          creeLe: { gte: debutDuMoisParis(maintenant) },
        },
      });
      if (nombre >= EXAMENS_AUTO_PAR_FICHE_ET_MOIS) return { ok: false, motif: "limite" };
    }

    const ligne = await db.teamPageExamen.create({
      data: {
        memberId: e.memberId,
        declencheur: e.declencheur,
        demandePar: e.demandePar.slice(0, 64),
        etat: "en_attente",
      },
      select: { id: true },
    });
    const sansFile = () =>
      db.teamPageExamen.update({
        where: { id: ligne.id },
        data: {
          etat: "termine",
          verdict: "non_rendu",
          motif: "file_absente",
          termineLe: maintenant,
        },
      });
    if (!equipeTextesQueue) {
      await sansFile();
      return { ok: true, id: ligne.id };
    }
    try {
      await equipeTextesQueue.add(
        "examiner",
        { tache: "examiner", ameliorationId: ligne.id, examenId: ligne.id },
        { jobId: `equipe-examen-${ligne.id}` },
      );
    } catch {
      try {
        await sansFile();
      } catch {
        // la demande reste enregistrée : la console la montrera « interrompue » au bout de 15 minutes
      }
    }
    return { ok: true, id: ligne.id };
  } catch {
    return { ok: false, motif: "indisponible" };
  }
}
