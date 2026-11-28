/**
 * Porte qualité : tâche de l'instantané hebdomadaire des cohortes (Q12).
 *
 * S'appuie UNIQUEMENT sur des données déjà collectées :
 * - les routes publiques de la rubrique blog (`site_route`), comme le suivi C12, pour dater
 *   les contenus et retrouver leur chemin ;
 * - l'ingestion Search Console du pilotage (P4 : `gsc_page_jours`, `gsc_import_runs`) et
 *   l'inspection d'URL (P5 : `gsc_inspections`). Si ces tables sont absentes (fenêtre
 *   app/worker) ou la fenêtre incomplète, la mesure vaut `null` (« indisponible »), jamais 0 ;
 * - les verdicts de la porte en mode « reel » (Q10) pour la note moyenne et les dérogations.
 *
 * Module SANS E/S : tous les accès sont injectés (`AccesCohortes`) et l'horloge aussi. Aucune
 * décision : la tâche écrit un instantané et rend des compteurs.
 */

import { estUnArticle } from "@/server/content-gen/suivi/tache";
import {
  ajouterJours,
  bornesSemaine,
  construireInstantane,
  fenetreImpressionsCohorte,
  jourUtc,
  semainesARecalculer,
  type ContenuCohorte,
  type InspectionCohorte,
  type InstantaneCohorte,
  type JourGscCohorte,
  type VerdictCohorte,
} from "./cohortes";

const JOUR_MS = 86_400_000;

/**
 * Tout ce que la tâche a le droit de demander à l'extérieur. Les erreurs de table absente
 * (P2021/P2022) levées par ces accès sont traduites en « indisponible » par la tâche.
 */
export interface AccesCohortes {
  readonly routes: (bornes: {
    debut: Date;
    finExclue: Date;
  }) => Promise<ReadonlyArray<{ pathRendered: string | null; createdAt: Date }>>;
  readonly inspections: (
    chemins: ReadonlyArray<string>,
    limite: Date,
  ) => Promise<ReadonlyArray<InspectionCohorte>>;
  readonly joursGsc: (
    chemins: ReadonlyArray<string>,
    debut: Date,
    finExclue: Date,
  ) => Promise<ReadonlyArray<JourGscCohorte>>;
  readonly joursCollectes: (debut: Date, finExclue: Date) => Promise<number>;
  /** Verdicts du point final des contenus de la cohorte (chemins `/fr/blog/…`). */
  readonly verdicts: (chemins: ReadonlyArray<string>) => Promise<ReadonlyArray<VerdictCohorte>>;
  readonly ecrire: (instantane: InstantaneCohorte) => Promise<unknown>;
}

export interface DepsCohortes {
  readonly acces: AccesCohortes;
  readonly maintenant: () => Date;
}

export interface BilanCohortes {
  readonly semaines: number;
  readonly ecrites: number;
  /** Semaines dont au moins une source Search Console était absente. */
  readonly gscIndisponibles: number;
}

/** Fenêtre app/worker : table (P2021) ou colonne (P2022) absente. */
function estTableAbsente(e: unknown): boolean {
  if (typeof e !== "object" || e === null) return false;
  const code = (e as { code?: unknown }).code;
  return code === "P2021" || code === "P2022";
}

interface LectureGsc {
  readonly inspections: ReadonlyArray<InspectionCohorte> | null;
  readonly jours: ReadonlyArray<JourGscCohorte> | null;
  readonly complete: boolean;
  readonly disponible: boolean;
}

/**
 * Lit Search Console pour une cohorte. Une table absente rend la source indisponible SANS
 * faire échouer la tâche : la ligne de cohorte est quand même écrite, ses mesures à `null`.
 */
async function lireGsc(
  acces: AccesCohortes,
  contenus: ReadonlyArray<ContenuCohorte>,
  maintenant: Date,
): Promise<LectureGsc> {
  const fenetre = fenetreImpressionsCohorte(contenus);
  if (fenetre === null) {
    // Aucun contenu : une cohorte vide vaut zéro, réellement.
    return { inspections: [], jours: [], complete: true, disponible: true };
  }
  const chemins = [...new Set(contenus.map((c) => c.chemin))];
  const limiteInspection = ajouterJours(fenetre.finExclue, 2);
  try {
    const [inspections, jours, joursReussis] = await Promise.all([
      acces.inspections(chemins, limiteInspection),
      acces.joursGsc(chemins, fenetre.debut, fenetre.finExclue),
      acces.joursCollectes(fenetre.debut, fenetre.finExclue),
    ]);
    const joursFenetre = Math.round(
      (fenetre.finExclue.getTime() - fenetre.debut.getTime()) / JOUR_MS,
    );
    // La fenêtre n'est complète que si elle est révolue ET si chaque jour a été collecté.
    const complete =
      jourUtc(maintenant).getTime() >= fenetre.finExclue.getTime() &&
      joursReussis >= joursFenetre;
    return { inspections, jours, complete, disponible: true };
  } catch (e) {
    if (!estTableAbsente(e)) throw e;
    return { inspections: null, jours: null, complete: false, disponible: false };
  }
}

/** Verdicts du point final (mode « reel ») des contenus de la cohorte. Table absente : `null`. */
async function lireVerdicts(
  acces: AccesCohortes,
  contenus: ReadonlyArray<ContenuCohorte>,
): Promise<ReadonlyArray<VerdictCohorte> | null> {
  try {
    return await acces.verdicts(contenus.map((c) => c.chemin));
  } catch (e) {
    if (!estTableAbsente(e)) throw e;
    return null;
  }
}

/**
 * Recalcule les dernières semaines COMPLÈTES (la cohorte vieillit : J7/J14/J28 arrivent plus
 * tard) et écrit un instantané idempotent par semaine. Ne lève que sur une panne inattendue ;
 * une table du pilotage absente est traduite en « indisponible ».
 */
export async function tacheInstantaneCohortes(deps: DepsCohortes): Promise<BilanCohortes> {
  const maintenant = deps.maintenant();
  const semaines = semainesARecalculer(maintenant);
  let ecrites = 0;
  let gscIndisponibles = 0;

  for (const semaine of semaines) {
    const { debut, finExclue } = bornesSemaine(semaine);
    const routes = await deps.acces.routes({ debut, finExclue });
    // Un chemin = un contenu ; une route sans segment d'article (catégorie, tag…) est exclue.
    const parChemin = new Map<string, ContenuCohorte>();
    for (const route of routes) {
      if (!route.pathRendered || !estUnArticle(route.pathRendered)) continue;
      if (!parChemin.has(route.pathRendered)) {
        parChemin.set(route.pathRendered, {
          chemin: route.pathRendered,
          publieLe: route.createdAt,
        });
      }
    }
    const contenus = [...parChemin.values()];

    const gsc = await lireGsc(deps.acces, contenus, maintenant);
    if (!gsc.disponible) gscIndisponibles += 1;
    const verdicts = await lireVerdicts(deps.acces, contenus);
    const instantane = construireInstantane({
      semaine: debut,
      maintenant,
      contenus,
      inspections: gsc.inspections,
      joursGsc: gsc.jours,
      fenetreGscComplete: gsc.complete,
      verdicts,
    });

    await deps.acces.ecrire(instantane);
    ecrites += 1;
  }

  return { semaines: semaines.length, ecrites, gscIndisponibles };
}
