/**
 * Indicateur et verdict PAR RECETTE × type de page (fiche P-autonomie-9). LECTURE SEULE : tables
 * existantes (`seo_modifications`, `gsc_inspections`), rien n'est écrit, aucune IA.
 *
 * - `mesure.ts` ne juge que les clics, et une page isolée atteint rarement le plancher
 *   d'impressions. Ici, l'indicateur dépend de la recette (indexation ou clics) et les verdicts sont
 *   regroupés par recette × type de page.
 * - Une inspection ne compte comme « après » que si le dernier passage du robot est postérieur à la
 *   mise en ligne : l'inspection de Google rend l'état du dernier passage, pas l'état du jour.
 * - Recette d'une modification : `origine` = `recette:<cause>` si elle est écrite (liste fermée),
 *   sinon la cause Google lue dans la dernière inspection d'avant la mise en ligne, sinon « sans_recette ».
 * - Résultats enrichis : un type perdu, ou en erreur alors qu'il ne l'était pas, rend « nuisible ».
 *   Les apparences (`searchAppearance`) n'existent que pour le site entier : elles ne sont pas
 *   attribuables à une page et restent dans la section « objectifs » du dossier.
 * - Sortie : codes fermés et nombres. Aucun chemin, aucune requête, aucun texte libre.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { classerCauseGoogle } from "../diagnostic/moteur";
import { CAUSES_GOOGLE, CAUSES_INTERNES, type CauseDiagnostic } from "../diagnostic/recettes";
import { normaliserChemin } from "../donnees/chemins";
import { MISES_A_JOUR_GOOGLE, type MiseAJourGoogle } from "../donnees/mises-a-jour-google";
import { typePageDepuisChemin, type TypePage } from "../donnees/types-page";
import { ajouterJours, enJour } from "../ingestion/dates";
import {
  JOURS_ATTENTE_REEXPLORATION,
  NON_REEXPLOREE,
  TYPE_PAGE_CORRIGEE,
  TYPE_REDIRECTION_301,
  TYPES_HORS_REGISTRE_RECETTES,
} from "./types-mesures";

export const PREFIXE_ORIGINE_RECETTE = "recette:";
export const SANS_RECETTE = "sans_recette";
/** Avant ce délai, une cause qui persiste n'est pas encore un échec. */
export const JOURS_VERDICT = 28;
/** Fenêtres de clics de `mesure-tache.ts` : [J−31, J−3] et [J+3, J+31]. */
const JOURS_FENETRE_CLICS = 31;
/** Verdicts concluants exigés avant de juger un groupe (lot O § 6.2). */
export const CONCLUANTS_MIN = 3;
export const NUISIBLES_MIN = 2;
export const PART_EFFICACE_MIN = 2 / 3;
const HISTORIQUE_JOURS = 180;
const MODIFICATIONS_MAX = 500;
const LOT_CHEMINS = 100;
const MS_JOUR = 864e5;

export type CleRecette = CauseDiagnostic | typeof SANS_RECETTE;
export type VerdictPage =
  | "efficace"
  | "sans_effet"
  | "nuisible"
  | "non_concluant"
  | "perturbe"
  | "en_attente"
  | typeof NON_REEXPLOREE;
export type VerdictGroupe = "efficace" | "sans_effet" | "nuisible" | "non_concluant";
export type Indicateur = "indexation" | "clics";

const CAUSES: ReadonlySet<string> = new Set([...CAUSES_GOOGLE, ...CAUSES_INTERNES]);

/** Recettes qui changent l'aperçu dans les résultats : jugées sur les clics. Les autres, sur l'indexation. */
const JUGEES_SUR_LES_CLICS: ReadonlySet<CleRecette> = new Set<CleRecette>([
  "titre_en_double",
  "description_en_double",
  "titre_absent",
  "description_absente",
  "titre_gabarit",
  "annee_perimee",
  "bourrage_mots_cles",
  SANS_RECETTE,
]);

/** L'exclusion peut être l'état voulu (la recette agit alors sur les liens et le plan) : sa persistance ne prouve rien. */
const PERSISTANCE_NON_CONCLUANTE: ReadonlySet<CleRecette> = new Set<CleRecette>([
  "redirection",
  "introuvable_404",
  "bloquee_robots",
  "noindex",
  "acces_refuse",
  "autre",
]);

export const indicateurDe = (r: CleRecette): Indicateur =>
  JUGEES_SUR_LES_CLICS.has(r) ? "clics" : "indexation";

export interface InspectionLue {
  readonly chemin: string;
  readonly inspecteLe: Date;
  readonly couverture: string | null;
  readonly canoniqueGoogle: string | null;
  readonly canoniqueDeclaree: string | null;
  readonly robotsTxtState: string | null;
  readonly pageFetchState: string | null;
  readonly indexingState: string | null;
  readonly dernierPassageRobot: Date | null;
  readonly richResultsResult: unknown;
}

export interface ModificationLue {
  readonly url: string | null;
  readonly origine: string;
  readonly appliqueeLe: Date | null;
  readonly annuleeLe: Date | null;
  readonly mesureApres: unknown;
}

export interface VerdictRecette {
  readonly recette: CleRecette;
  readonly typePage: TypePage;
  readonly indicateur: Indicateur;
  /** Pages distinctes (la dernière modification de chaque page). */
  readonly pages: number;
  readonly concluants: number;
  readonly detail: Readonly<Record<VerdictPage, number>>;
  readonly verdict: VerdictGroupe;
}

/** Recette écrite dans `origine` ; `null` si absente ou hors de la liste fermée. */
export function recetteDepuisOrigine(origine: string): CauseDiagnostic | null {
  if (!origine.startsWith(PREFIXE_ORIGINE_RECETTE)) return null;
  const code = origine.slice(PREFIXE_ORIGINE_RECETTE.length);
  return CAUSES.has(code) ? (code as CauseDiagnostic) : null;
}

interface Enrichis {
  readonly types: ReadonlySet<string>;
  readonly enErreur: ReadonlySet<string>;
}

/** `null` = inconnu (jamais « aucun ») : résumé absent, illisible ou tronqué. */
function lireEnrichis(v: unknown): Enrichis | null {
  if (typeof v !== "object" || v === null) return null;
  const r = v as { types?: unknown; erreurs?: unknown; tronque?: unknown };
  if (r.tronque === true || !Array.isArray(r.types) || !Array.isArray(r.erreurs)) return null;
  const types = r.types.filter((x): x is string => typeof x === "string");
  const erreurs = r.erreurs.filter((x): x is string => typeof x === "string");
  return {
    types: new Set(types),
    enErreur: new Set(types.filter((t) => erreurs.some((e) => e.startsWith(`${t} :`)))),
  };
}

/** Un type de résultat enrichi a disparu, ou est passé en erreur. Faux si l'un des relevés est inconnu. */
export function enrichisDegrades(avant: unknown, apres: unknown): boolean {
  const a = lireEnrichis(avant);
  const b = lireEnrichis(apres);
  if (!a || !b) return false;
  return (
    [...a.types].some((t) => !b.types.has(t)) || [...b.enErreur].some((t) => !a.enErreur.has(t))
  );
}

function verdictClics(mesureApres: unknown): VerdictPage {
  const m = mesureApres as { verdict?: unknown; final?: unknown } | null | undefined;
  if (m?.final !== true) return "en_attente";
  if (m.verdict === "amelioration") return "efficace";
  if (m.verdict === "neutre") return "sans_effet";
  if (m.verdict === "degradation_confirmee") return "nuisible";
  if (m.verdict === NON_REEXPLOREE) return NON_REEXPLOREE;
  return "non_concluant";
}

/**
 * Dernier jour de la fenêtre « après » du relevé final (`fenetreApres` de `mesure-tache.ts`) : J+28,
 * repoussé à 9 jours après la réexploration (3 jours de retard des données, puis 7 jours de clics).
 */
function finFenetreClics(jour0: string, mesureApres: unknown): string {
  const fin = ajouterJours(jour0, JOURS_VERDICT);
  const brut = (mesureApres as { reexploreeLe?: unknown } | null | undefined)?.reexploreeLe;
  const t = typeof brut === "string" ? Date.parse(brut) : NaN;
  if (Number.isNaN(t)) return fin;
  const finMin = ajouterJours(enJour(new Date(t)), 9);
  return finMin > fin ? finMin : fin;
}

const chevauche = (debut: string, fin: string, maj: ReadonlyArray<MiseAJourGoogle>): boolean =>
  maj.some((m) => m.debut <= fin && m.fin >= debut);

export interface EntreeVerdictPage {
  readonly origine: string;
  readonly appliqueeLe: Date;
  readonly annulee: boolean;
  /** Fin de la période attribuable : modification suivante de la page, ou annulation. */
  readonly jusqua: Date | null;
  /** Modification suivante de la page, hors annulation : au-delà, les clics mesurent les deux. */
  readonly suivanteLe?: Date | null;
  readonly mesureApres: unknown;
  /** Inspections de la page, dans n'importe quel ordre. */
  readonly inspections: ReadonlyArray<InspectionLue>;
}

export function jugerPage(
  e: EntreeVerdictPage,
  maintenant: Date,
  misesAJour: ReadonlyArray<MiseAJourGoogle> = MISES_A_JOUR_GOOGLE,
): { readonly recette: CleRecette; readonly verdict: VerdictPage } {
  const t0 = e.appliqueeLe.getTime();
  const triees = [...e.inspections].sort((a, b) => a.inspecteLe.getTime() - b.inspecteLe.getTime());
  const avant = triees.filter((i) => i.inspecteLe.getTime() < t0).at(-1) ?? null;
  const apres =
    triees
      .filter(
        (i) =>
          i.dernierPassageRobot !== null &&
          i.dernierPassageRobot.getTime() >= t0 &&
          (e.jusqua === null || i.inspecteLe.getTime() < e.jusqua.getTime()),
      )
      .at(-1) ?? null;

  const causeAvant = avant ? classerCauseGoogle(avant) : null;
  const recette: CleRecette = recetteDepuisOrigine(e.origine) ?? causeAvant ?? SANS_RECETTE;

  const jour0 = enJour(e.appliqueeLe);
  const clicsLus = verdictClics(e.mesureApres);
  // Page modifiée de nouveau pendant la fenêtre : l'effet n'est attribuable à aucune des deux.
  const clicsMeles =
    !!e.suivanteLe && enJour(e.suivanteLe) <= finFenetreClics(jour0, e.mesureApres);
  const clics = clicsMeles && clicsLus !== NON_REEXPLOREE ? "non_concluant" : clicsLus;
  const clicsPerturbes = chevauche(
    ajouterJours(jour0, -JOURS_FENETRE_CLICS),
    ajouterJours(jour0, JOURS_FENETRE_CLICS),
    misesAJour,
  );
  const jugement = (
    v: VerdictPage,
    perturbe: boolean,
  ): { readonly recette: CleRecette; readonly verdict: VerdictPage } => ({
    recette,
    verdict:
      perturbe && (v === "efficace" || v === "sans_effet" || v === "nuisible") ? "perturbe" : v,
  });

  // Un effet nuisible prime sur l'indicateur de la recette.
  if (clics === "nuisible" && !clicsPerturbes) return jugement(clics, false);
  if (avant && apres && enrichisDegrades(avant.richResultsResult, apres.richResultsResult))
    return jugement("nuisible", chevauche(jour0, enJour(apres.inspecteLe), misesAJour));

  if (indicateurDe(recette) === "clics") {
    // Annulée avant la fin de la mesure : plus rien ne viendra.
    if (e.annulee && clics === "en_attente") return jugement("non_concluant", false);
    return jugement(clics, clicsPerturbes);
  }

  const age = maintenant.getTime() - t0;
  const close = e.jusqua !== null && e.jusqua.getTime() <= maintenant.getTime();
  if (!apres) {
    if (close) return jugement("non_concluant", false);
    return jugement(
      age < JOURS_ATTENTE_REEXPLORATION * MS_JOUR ? "en_attente" : NON_REEXPLOREE,
      false,
    );
  }
  const perturbe = chevauche(jour0, enJour(apres.inspecteLe), misesAJour);
  // Sans état « avant » ni « après » lisible, on ne devine pas.
  if (!avant?.couverture || !apres.couverture) return jugement("non_concluant", false);
  const causeApres = classerCauseGoogle(apres);
  if (causeAvant === null) {
    // Déjà sans motif d'exclusion avant : une recette d'indexation ne pouvait que nuire.
    return jugement(causeApres === null ? "non_concluant" : "nuisible", perturbe);
  }
  // Fausse page d'erreur devenue un vrai 404 : l'une des deux issues voulues par la recette.
  if (causeApres === null || (causeAvant === "soft_404" && causeApres === "introuvable_404"))
    return jugement("efficace", perturbe);
  if (PERSISTANCE_NON_CONCLUANTE.has(causeAvant)) return jugement("non_concluant", false);
  if (apres.inspecteLe.getTime() - t0 < JOURS_VERDICT * MS_JOUR)
    return jugement(close ? "non_concluant" : "en_attente", false);
  return jugement("sans_effet", perturbe);
}

export function verdictGroupe(d: Readonly<Record<VerdictPage, number>>): VerdictGroupe {
  if (d.nuisible >= NUISIBLES_MIN) return "nuisible";
  const concluants = d.efficace + d.sans_effet + d.nuisible;
  if (concluants < CONCLUANTS_MIN) return "non_concluant";
  if (d.nuisible === 0 && d.efficace / concluants >= PART_EFFICACE_MIN) return "efficace";
  return "sans_effet";
}

const detailVide = (): Record<VerdictPage, number> => ({
  efficace: 0,
  sans_effet: 0,
  nuisible: 0,
  non_concluant: 0,
  perturbe: 0,
  en_attente: 0,
  non_reexploree: 0,
});

/**
 * Regroupement PUR : une page compte une fois par recette (sa modification la plus récente).
 * `partiesEn301` : jour où une page est devenue la source d'une 301. Ce que Google en dit ensuite
 * (« page avec redirection ») vient de la 301, pas de la correction.
 */
export function regrouperParRecette(
  modifications: ReadonlyArray<ModificationLue>,
  inspections: ReadonlyArray<InspectionLue>,
  maintenant: Date,
  misesAJour: ReadonlyArray<MiseAJourGoogle> = MISES_A_JOUR_GOOGLE,
  partiesEn301: ReadonlyMap<string, Date> = new Map(),
): VerdictRecette[] {
  const inspectionsPar = new Map<string, InspectionLue[]>();
  for (const i of inspections) {
    const l = inspectionsPar.get(i.chemin);
    if (l) l.push(i);
    else inspectionsPar.set(i.chemin, [i]);
  }
  const modsPar = new Map<string, Array<ModificationLue & { readonly appliqueeLe: Date }>>();
  for (const m of modifications) {
    const chemin = m.url ? normaliserChemin(m.url) : null;
    if (!chemin || !m.appliqueeLe) continue;
    const l = modsPar.get(chemin) ?? [];
    l.push({ ...m, appliqueeLe: m.appliqueeLe });
    modsPar.set(chemin, l);
  }

  const groupes = new Map<
    string,
    { recette: CleRecette; typePage: TypePage; detail: Record<VerdictPage, number> }
  >();
  for (const [chemin, mods] of modsPar) {
    const typePage = typePageDepuisChemin(chemin);
    const dejaVues = new Set<CleRecette>();
    // De la plus récente à la plus ancienne.
    for (const m of mods.sort((a, b) => b.appliqueeLe.getTime() - a.appliqueeLe.getTime())) {
      const suivantes = [...mods.map((x) => x.appliqueeLe), partiesEn301.get(chemin)]
        .map((d) => d?.getTime() ?? 0)
        .filter((t) => t > m.appliqueeLe.getTime());
      const suivanteLe = suivantes.length > 0 ? new Date(Math.min(...suivantes)) : null;
      if (m.annuleeLe) suivantes.push(m.annuleeLe.getTime());
      const { recette, verdict } = jugerPage(
        {
          origine: m.origine,
          appliqueeLe: m.appliqueeLe,
          annulee: m.annuleeLe !== null,
          jusqua: suivantes.length > 0 ? new Date(Math.min(...suivantes)) : null,
          suivanteLe,
          mesureApres: m.mesureApres,
          inspections: inspectionsPar.get(chemin) ?? [],
        },
        maintenant,
        misesAJour,
      );
      if (dejaVues.has(recette)) continue;
      dejaVues.add(recette);
      const cle = `${recette}|${typePage}`;
      const g = groupes.get(cle) ?? { recette, typePage, detail: detailVide() };
      g.detail[verdict] += 1;
      groupes.set(cle, g);
    }
  }
  return [...groupes.values()]
    .map(({ recette, typePage, detail }) => ({
      recette,
      typePage,
      indicateur: indicateurDe(recette),
      pages: Object.values(detail).reduce((s, n) => s + n, 0),
      concluants: detail.efficace + detail.sans_effet + detail.nuisible,
      detail,
      verdict: verdictGroupe(detail),
    }))
    .sort(
      (a, b) =>
        b.concluants - a.concluants ||
        b.pages - a.pages ||
        `${a.recette}|${a.typePage}`.localeCompare(`${b.recette}|${b.typePage}`),
    );
}

/** Page de départ d'une 301, lue dans `avant` de sa ligne ; `null` si illisible. */
export function sourceDe301(avant: unknown): string | null {
  const source = (avant as { source?: unknown } | null | undefined)?.source;
  return typeof source === "string" ? normaliserChemin(source) : null;
}

/** Lecture bornée puis regroupement. Lève si une table ne répond pas : l'appelant dit « indisponible ». */
export async function lireVerdictsParRecette(
  prisma: Pick<PrismaClient, "seoModification" | "gscInspection">,
  maintenant: Date,
): Promise<VerdictRecette[]> {
  const depuis = new Date(maintenant.getTime() - HISTORIQUE_JOURS * MS_JOUR);
  const lire = (cibleType: string | { in: string[] }) =>
    prisma.seoModification.findMany({
      where: {
        cibleType,
        etat: { in: ["appliquee", "mesuree", "annulee"] },
        appliqueeLe: { not: null, gte: depuis },
        url: { not: null },
      },
      orderBy: { appliqueeLe: "desc" },
      take: MODIFICATIONS_MAX,
      select: {
        id: true,
        url: true,
        origine: true,
        appliqueeLe: true,
        annuleeLe: true,
        mesureApres: true,
      },
    });
  // Lues à part : les lignes du registre des recettes n'évincent aucun autre type.
  const historiques = await lire({ in: [...TYPES_HORS_REGISTRE_RECETTES] });
  const corrigees = await lire(TYPE_PAGE_CORRIGEE);
  const modifications = [
    ...new Map([...historiques, ...corrigees].map((m) => [m.id ?? m, m])).values(),
  ];
  const partiesEn301 = new Map<string, Date>();
  if (modifications.length > 0) {
    const redirections = await prisma.seoModification.findMany({
      where: { cibleType: TYPE_REDIRECTION_301, appliqueeLe: { not: null, gte: depuis } },
      orderBy: { appliqueeLe: "desc" },
      take: MODIFICATIONS_MAX,
      select: { avant: true, appliqueeLe: true },
    });
    for (const r of redirections) {
      const source = sourceDe301(r.avant);
      if (source && r.appliqueeLe) partiesEn301.set(source, r.appliqueeLe);
    }
  }
  const chemins = [
    ...new Set(
      modifications
        .map((m) => (m.url ? normaliserChemin(m.url) : null))
        .filter((c): c is string => c !== null),
    ),
  ];
  const inspections: InspectionLue[] = [];
  for (let i = 0; i < chemins.length; i += LOT_CHEMINS) {
    inspections.push(
      ...(await prisma.gscInspection.findMany({
        where: {
          chemin: { in: chemins.slice(i, i + LOT_CHEMINS) },
          // Marge avant la plus ancienne modification, pour trouver son état d'origine.
          inspecteLe: { gte: new Date(depuis.getTime() - HISTORIQUE_JOURS * MS_JOUR) },
        },
        select: {
          chemin: true,
          inspecteLe: true,
          couverture: true,
          canoniqueGoogle: true,
          canoniqueDeclaree: true,
          robotsTxtState: true,
          pageFetchState: true,
          indexingState: true,
          dernierPassageRobot: true,
          richResultsResult: true,
        },
      })),
    );
  }
  return regrouperParRecette(
    modifications,
    inspections,
    maintenant,
    MISES_A_JOUR_GOOGLE,
    partiesEn301,
  );
}
