/**
 * SOURCE UNIQUE des clics, affichages et positions Google (lot C4 du plan I, 2026-12-07).
 *
 * Avant : onze endroits recalculaient chacun leur somme sur `GscPageJour` (écran de pilotage,
 * fiche d'une page d'équipe, tâches, rapports…), avec des fenêtres et des filtres propres : deux
 * écrans pouvaient afficher deux « clics sur 28 jours » différents. Tout chiffre de clics lu en
 * base passe désormais par CE module ; le test `source-unique-des-chiffres.spec.ts` échoue si un
 * autre fichier réapparaît avec sa propre agrégation.
 *
 * Lecture seule. Les erreurs sont laissées à l'appelant (chaque section décide de son état
 * « indisponible » : jamais un zéro sur une panne).
 */
import type { Prisma, PrismaClient } from "../../../../prisma/generated/client";

export type LecteurClicsGoogle = Pick<PrismaClient, "gscPageJour">;

/** Le type de recherche par défaut du site : la recherche web (pas image, vidéo, Discover). */
export const TYPE_RECHERCHE_DEFAUT = "web";

export interface SommeClics {
  readonly clics: number;
  readonly impressions: number;
  /** Somme des positions pondérée par les impressions ; la position moyenne = `positionSum / impressions`. */
  readonly positionSum: number;
}

export interface FiltreClics {
  /** Premier jour inclus (UTC). */
  readonly debut: Date;
  /** Dernier jour inclus (UTC) ; absent = jusqu'à aujourd'hui. */
  readonly fin?: Date;
  /** Premier jour EXCLU (UTC), pour une fenêtre `[debut, finExclue[` ; sans effet si absent. */
  readonly finExclue?: Date;
  /** Une page précise (chemin normalisé). */
  readonly chemin?: string;
  /** Absent = « web » ; `null` = tous les types de recherche confondus (à n'utiliser que sciemment). */
  readonly typeRecherche?: string | null;
}

function ou(f: FiltreClics): Prisma.GscPageJourWhereInput {
  return {
    ...(f.chemin === undefined ? {} : { chemin: f.chemin }),
    ...(f.typeRecherche === null
      ? {}
      : { typeRecherche: f.typeRecherche ?? TYPE_RECHERCHE_DEFAUT }),
    date: {
      gte: f.debut,
      ...(f.fin === undefined ? {} : { lte: f.fin }),
      ...(f.finExclue === undefined ? {} : { lt: f.finExclue }),
    },
  };
}

/** Total (une page ou tout le site) sur une période. */
export async function lireSommeClicsGoogle(
  db: LecteurClicsGoogle,
  filtre: FiltreClics,
): Promise<SommeClics> {
  const r = await db.gscPageJour.aggregate({
    where: ou(filtre),
    _sum: { clics: true, impressions: true, positionSum: true },
  });
  return {
    clics: r._sum.clics ?? 0,
    impressions: r._sum.impressions ?? 0,
    positionSum: r._sum.positionSum ?? 0,
  };
}

export interface SommeParTypePage extends SommeClics {
  readonly typePage: string | null;
}

/** Totaux par type de page sur une période (vue d'ensemble de l'écran de pilotage). */
export async function lireClicsGoogleParTypePage(
  db: LecteurClicsGoogle,
  filtre: FiltreClics,
): Promise<SommeParTypePage[]> {
  const lignes = await db.gscPageJour.groupBy({
    by: ["typePage"],
    where: ou(filtre),
    _sum: { clics: true, impressions: true, positionSum: true },
  });
  return lignes.map((l) => ({
    typePage: l.typePage,
    clics: l._sum.clics ?? 0,
    impressions: l._sum.impressions ?? 0,
    positionSum: l._sum.positionSum ?? 0,
  }));
}

export interface SommeParPage extends SommeClics {
  readonly chemin: string;
  readonly typePage: string | null;
}

/** Les pages les plus affichées sur une période, filtrables par type de page. */
export async function lireClicsGoogleParPage(
  db: LecteurClicsGoogle,
  filtre: FiltreClics & { readonly type?: string | undefined; readonly limite: number },
): Promise<SommeParPage[]> {
  const type = filtre.type;
  const lignes = await db.gscPageJour.groupBy({
    by: ["chemin", "typePage"],
    where: {
      ...ou(filtre),
      ...(type === undefined || type === ""
        ? {}
        : type === "autre"
          ? { OR: [{ typePage: null }, { typePage: "autre" }] }
          : { typePage: type }),
    },
    _sum: { clics: true, impressions: true, positionSum: true },
    orderBy: { _sum: { impressions: "desc" } },
    take: filtre.limite,
  });
  return lignes.map((l) => ({
    chemin: l.chemin,
    typePage: l.typePage,
    clics: l._sum.clics ?? 0,
    impressions: l._sum.impressions ?? 0,
    positionSum: l._sum.positionSum ?? 0,
  }));
}

/** Totaux de CHAQUE page sur une période, sans limite (P-mesure-8 : effet d'une mise en ligne). */
export async function lireSommesGoogleParChemin(
  db: LecteurClicsGoogle,
  filtre: Pick<FiltreClics, "debut" | "fin" | "typeRecherche">,
): Promise<Map<string, SommeClics>> {
  const lignes = await db.gscPageJour.groupBy({
    by: ["chemin"],
    where: ou(filtre),
    _sum: { clics: true, impressions: true, positionSum: true },
  });
  return new Map(
    lignes.map((l) => [
      l.chemin,
      {
        clics: l._sum.clics ?? 0,
        impressions: l._sum.impressions ?? 0,
        positionSum: l._sum.positionSum ?? 0,
      },
    ]),
  );
}

export interface ClicsDuJour {
  /** Jour (AAAA-MM-JJ, UTC). */
  readonly jour: string;
  readonly clics: number;
  readonly impressions: number;
}

/** Clics et affichages de tout le site, jour par jour (courbe). Un jour sans ligne n'est pas rendu. */
export async function lireClicsGoogleParJour(
  db: LecteurClicsGoogle,
  filtre: Pick<FiltreClics, "debut" | "fin" | "typeRecherche">,
): Promise<ClicsDuJour[]> {
  const lignes = await db.gscPageJour.groupBy({
    by: ["date"],
    where: ou(filtre),
    _sum: { clics: true, impressions: true },
    orderBy: { date: "asc" },
  });
  return lignes.map((l) => ({
    jour: l.date.toISOString().slice(0, 10),
    clics: l._sum.clics ?? 0,
    impressions: l._sum.impressions ?? 0,
  }));
}

export interface ClicsTypePageJour {
  readonly typePage: string | null;
  /** Jour (AAAA-MM-JJ, UTC). */
  readonly jour: string;
  readonly clics: number;
}

/** Clics par type de page et par jour (P-mesure-4 : baisse par gabarit). Un jour sans ligne n'est pas rendu. */
export async function lireClicsGoogleParTypePageEtJour(
  db: LecteurClicsGoogle,
  filtre: Pick<FiltreClics, "debut" | "fin" | "typeRecherche">,
): Promise<ClicsTypePageJour[]> {
  const lignes = await db.gscPageJour.groupBy({
    by: ["typePage", "date"],
    where: ou(filtre),
    _sum: { clics: true },
  });
  return lignes.map((l) => ({
    typePage: l.typePage,
    jour: l.date.toISOString().slice(0, 10),
    clics: l._sum.clics ?? 0,
  }));
}

export interface ClicsTypeJourPage {
  readonly date: Date;
  readonly typeRecherche: string;
  readonly chemin: string;
  readonly clics: number;
  readonly impressions: number;
}

/** P-images-1 : un total par jour, type de recherche et page (images, vidéos, Discover, Lens). */
export async function lireClicsGoogleParTypeRecherche(
  db: LecteurClicsGoogle,
  filtre: { readonly debut: Date; readonly types: ReadonlyArray<string> },
): Promise<ClicsTypeJourPage[]> {
  const lignes = await db.gscPageJour.groupBy({
    by: ["date", "typeRecherche", "chemin"],
    where: { typeRecherche: { in: [...filtre.types] }, date: { gte: filtre.debut } },
    _sum: { clics: true, impressions: true },
  });
  return lignes.map((l) => ({
    date: l.date,
    typeRecherche: l.typeRecherche,
    chemin: l.chemin,
    clics: l._sum.clics ?? 0,
    impressions: l._sum.impressions ?? 0,
  }));
}

/**
 * Clics par chemin (normalisé) depuis une date, TOUS types de recherche (web, image, Discover…) :
 * P-sitemap-8 ne retire jamais du plan une page qui reçoit encore le moindre clic Google.
 */
export async function lireClicsParCheminTousTypes(
  db: LecteurClicsGoogle,
  chemins: ReadonlyArray<string>,
  debut: Date,
): Promise<Map<string, number>> {
  if (chemins.length === 0) return new Map();
  const lignes = await db.gscPageJour.groupBy({
    by: ["chemin"],
    where: { chemin: { in: [...chemins] }, date: { gte: debut } },
    _sum: { clics: true },
  });
  return new Map(lignes.map((l) => [l.chemin, l._sum?.clics ?? 0]));
}

export interface SommeParChemin extends SommeClics {
  readonly chemin: string;
}

/**
 * Totaux PAR PAGE sur une période (un chemin = une ligne), sans regroupement par type de page.
 * `chemins` limite aux pages demandées ; `limite` garde les pages les plus affichées (sans limite :
 * toutes les pages, sans tri imposé). Sert aux tâches du worker, aux rapports et au dossier.
 */
export async function lireClicsGoogleParChemin(
  db: LecteurClicsGoogle,
  filtre: FiltreClics & {
    readonly chemins?: ReadonlyArray<string> | undefined;
    readonly limite?: number | undefined;
  },
): Promise<SommeParChemin[]> {
  const { chemins, limite } = filtre;
  const where = { ...ou(filtre), ...(chemins ? { chemin: { in: [...chemins] } } : {}) };
  const somme = { clics: true, impressions: true, positionSum: true } as const;
  const lignes = limite
    ? await db.gscPageJour.groupBy({
        by: ["chemin"],
        where,
        _sum: somme,
        orderBy: { _sum: { impressions: "desc" } },
        take: limite,
      })
    : await db.gscPageJour.groupBy({ by: ["chemin"], where, _sum: somme });
  return lignes.map((l) => ({
    chemin: l.chemin,
    clics: l._sum.clics ?? 0,
    impressions: l._sum.impressions ?? 0,
    positionSum: l._sum.positionSum ?? 0,
  }));
}

/** Nombre de jours distincts couverts par l'historique depuis `debut` (garde « l'historique est-il là ? »). */
export async function lireJoursCouvertsGoogle(
  db: LecteurClicsGoogle,
  filtre: Pick<FiltreClics, "debut" | "typeRecherche">,
): Promise<number> {
  const jours = await db.gscPageJour.groupBy({ by: ["date"], where: ou(filtre) });
  return jours.length;
}

/** P-mesure-10 : clics par page sur une période (hausses et baisses du rapport mensuel). */
export async function lireClicsGoogleToutesPages(
  db: LecteurClicsGoogle,
  filtre: Pick<FiltreClics, "debut" | "fin" | "typeRecherche">,
): Promise<Map<string, number>> {
  const lignes = await db.gscPageJour.groupBy({
    by: ["chemin"],
    where: ou(filtre),
    _sum: { clics: true },
  });
  return new Map(lignes.map((l) => [l.chemin, l._sum.clics ?? 0]));
}
