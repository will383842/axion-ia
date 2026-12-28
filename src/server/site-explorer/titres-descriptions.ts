/**
 * Titres, descriptions et contenu des pages publiques (fiche R10) — ANALYSE PURE : aucun accès base,
 * réseau ni variable d'environnement. Le worker d'anomalies (`site-route-anomaly-detector-worker.ts`)
 * lui passe les lignes déjà relevées et range le résultat dans `ContentGenConfig` (`seo:titres-descriptions`).
 *
 * Source unique : les doublons de titre et de description ne sont PAS recomptés ici. Ils viennent des
 * anomalies déjà écrites par le détecteur (`duplicate_meta_title`, `duplicate_meta_description`) ; les
 * orphelines viennent de R9 (maillage), jamais d'ici.
 *
 * Ajouts de la documentation Google (P2-google-7, S-google-6) :
 * - titre « micro-gabarit » : toutes les pages d'un même gabarit de route ne diffèrent que par un mot
 *   ou deux (le nom de la ville, en pratique) ;
 * - année périmée dans le titre ;
 * - bourrage de mots-clés : un même mot répété dans le titre ou le H1.
 *
 * Une page jamais inspectée, ou qui ne répond pas 200, n'est pas analysée : on ne prête pas un défaut
 * à ce qu'on n'a pas lu. Aucune donnée de trafic : des chemins publics, des nombres, des gabarits.
 */

import { FIN_TELECHARGEMENT } from "./raisons-hors-index";

/** Longueurs conseillées (caractères) : au-delà, Google tronque ou réécrit souvent ; en deçà, trop pauvre. */
export const TITRE_MIN = 25;
export const TITRE_MAX = 65;
export const DESCRIPTION_MIN = 70;
export const DESCRIPTION_MAX = 160;
/** Un gabarit ne compte qu'à partir de ce nombre de pages aux titres distincts. */
export const PAGES_MIN_GABARIT = 5;
/** Au plus ce nombre de mots variables entre le début et la fin communs du titre. */
export const MOTS_VARIABLES_MAX = 3;
/** Un même mot (4 lettres ou plus, hors mots outils) présent ce nombre de fois = bourrage. */
export const REPETITIONS_BOURRAGE = 3;
/** Exemples gardés par défaut et par famille : de quoi ouvrir les pages, pas une liste complète. */
export const EXEMPLES_MAX = 5;
/** Gabarits gardés au plus (les plus gros d'abord). */
export const GABARITS_MAX = 50;

export interface PageMeta {
  readonly id: string;
  readonly chemin: string;
  /** Gabarit de route (`/fr/formation-ia/[ville]`) : la même valeur pour toutes les pages d'un modèle. */
  readonly gabarit: string;
  /** Famille d'affichage (catégorie, sinon section). */
  readonly famille: string;
  readonly titre: string | null;
  readonly description: string | null;
  readonly h1: string | null;
}

export const DEFAUTS = [
  "titre_absent",
  "description_absente",
  "titre_en_double",
  "description_en_double",
  "titre_longueur",
  "description_longueur",
  "annee_perimee",
  "bourrage",
] as const;
export type DefautMeta = (typeof DEFAUTS)[number];

export interface CompteDefaut {
  readonly nombre: number;
  readonly exemples: ReadonlyArray<string>;
}

export interface FamilleMeta {
  readonly pages: number;
  readonly defauts: Readonly<Partial<Record<DefautMeta, CompteDefaut>>>;
}

export interface GabaritTitre {
  readonly famille: string;
  readonly gabarit: string;
  /** Forme commune du titre, la partie variable remplacée par « … ». */
  readonly modele: string;
  readonly pages: number;
  readonly exemples: ReadonlyArray<string>;
}

export interface EtatTitresDescriptions {
  readonly version: 1;
  readonly calculeLe: string;
  readonly annee: number;
  readonly pagesAnalysees: number;
  readonly familles: Readonly<Record<string, FamilleMeta>>;
  readonly gabarits: ReadonlyArray<GabaritTitre>;
}

export interface DoublonsLus {
  /** Ids des routes portant une anomalie `duplicate_meta_title` non résolue. */
  readonly titres: ReadonlySet<string>;
  /** Ids des routes portant une anomalie `duplicate_meta_description` non résolue. */
  readonly descriptions: ReadonlySet<string>;
}

const MOTS_OUTILS: ReadonlySet<string> = new Set([
  "pour",
  "avec",
  "dans",
  "sans",
  "vous",
  "votre",
  "vos",
  "nous",
  "notre",
  "leur",
  "leurs",
  "plus",
  "tout",
  "tous",
  "toute",
  "toutes",
  "entre",
  "chez",
  "sous",
  "comment",
  "quoi",
  "quel",
  "quelle",
  "this",
  "that",
  "with",
  "your",
  "from",
]);

/** Entités nommées les plus courantes ; les numériques (`&#x27;`, `&#39;`) sont décodées à part. */
const ENTITES: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/**
 * Texte servi tel que l'inspecteur l'a relevé dans le HTML BRUT (`site-route-inspector-worker.ts`) :
 * les entités ne sont pas décodées. React écrit `l&#x27;IA` pour « l'IA » : sans décodage, chaque
 * apostrophe compterait 6 caractères et gonflerait la longueur du titre.
 */
export function decoderEntites(s: string): string {
  return s.replace(/&(#[0-9]+|#x[0-9a-f]+|[a-z]+);/gi, (tout, corps: string) => {
    if (corps[0] === "#") {
      const n =
        corps[1] === "x" || corps[1] === "X"
          ? parseInt(corps.slice(2), 16)
          : parseInt(corps.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : tout;
    }
    return ENTITES[corps.toLowerCase()] ?? tout;
  });
}

const propre = (s: string | null): string =>
  decoderEntites(s ?? "")
    .replace(/\s+/g, " ")
    .trim();
const longueur = (s: string): number => [...s].length;

/** Mots d'un texte, en minuscules, accents retirés (« Lyon » et « lyon » sont le même mot). */
function mots(s: string): string[] {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Vrai si un mot significatif revient au moins `REPETITIONS_BOURRAGE` fois. */
export function estBourre(texte: string | null): boolean {
  const compte = new Map<string, number>();
  for (const m of mots(propre(texte))) {
    if (m.length < 4 || MOTS_OUTILS.has(m) || /^\d+$/.test(m)) continue;
    const n = (compte.get(m) ?? 0) + 1;
    if (n >= REPETITIONS_BOURRAGE) return true;
    compte.set(m, n);
  }
  return false;
}

/**
 * Année périmée : une année (2000-2099) strictement antérieure à `annee` dans le titre. Une plage qui
 * se termine sur l'année en cours ou après (« 2025-2027 ») n'est pas périmée.
 * Un NUMÉRO de texte n'est pas une année : « Règlement 2016/679 », « loi n° 2018-771 » (suivi d'un
 * numéro qui n'est pas une année), « ISO/IEC 42001:2023 » (précédé d'un numéro de norme).
 */
export function anneePerimee(titre: string | null, annee: number): boolean {
  const ans = [
    ...propre(titre).matchAll(/(?<![0-9]|[0-9][:/.])(20[0-9]{2})(?![0-9])(?:[-/–]([0-9]+))?/g),
  ].flatMap((m) =>
    m[2] !== undefined && !/^20[0-9]{2}$/.test(m[2])
      ? []
      : [Number(m[1]), ...(m[2] !== undefined ? [Number(m[2])] : [])],
  );
  if (ans.length === 0) return false;
  return Math.max(...ans) < annee;
}

/**
 * Titres d'un même gabarit qui ne diffèrent que par quelques mots (début et fin communs à tous).
 * `null` si le gabarit n'est pas un micro-gabarit (trop peu de pages, ou titres vraiment différents).
 */
export function modeleCommun(titres: ReadonlyArray<string>): string | null {
  const distincts = [...new Set(titres.map(propre).filter(Boolean))];
  if (distincts.length < PAGES_MIN_GABARIT) return null;
  const decoupes = distincts.map((t) => t.split(" "));
  const court = Math.min(...decoupes.map((d) => d.length));
  let debut = 0;
  while (
    debut < court &&
    decoupes.every((d) => d[debut]!.toLowerCase() === decoupes[0]![debut]!.toLowerCase())
  ) {
    debut += 1;
  }
  let fin = 0;
  while (
    fin < court - debut &&
    decoupes.every(
      (d) =>
        d[d.length - 1 - fin]!.toLowerCase() ===
        decoupes[0]![decoupes[0]!.length - 1 - fin]!.toLowerCase(),
    )
  ) {
    fin += 1;
  }
  // Il faut une partie commune réelle (au moins deux mots), sinon les titres sont simplement différents.
  if (debut + fin < 2) return null;
  if (decoupes.some((d) => d.length - debut - fin > MOTS_VARIABLES_MAX)) return null;
  const d0 = decoupes[0]!;
  return [...d0.slice(0, debut), "…", ...d0.slice(d0.length - fin)].join(" ");
}

function ajouter(
  familles: Map<string, { pages: number; defauts: Map<DefautMeta, { n: number; ex: string[] }> }>,
  famille: string,
  defaut: DefautMeta,
  chemin: string,
): void {
  const f = familles.get(famille)!;
  const c = f.defauts.get(defaut) ?? { n: 0, ex: [] };
  c.n += 1;
  if (c.ex.length < EXEMPLES_MAX) c.ex.push(chemin);
  f.defauts.set(defaut, c);
}

export function analyserTitresDescriptions(
  pages: ReadonlyArray<PageMeta>,
  doublons: DoublonsLus,
  maintenant: Date,
): EtatTitresDescriptions {
  const annee = maintenant.getUTCFullYear();
  const triees = [...pages].sort((a, b) => a.chemin.localeCompare(b.chemin));
  const familles = new Map<
    string,
    { pages: number; defauts: Map<DefautMeta, { n: number; ex: string[] }> }
  >();
  const parGabarit = new Map<string, { famille: string; titres: string[]; chemins: string[] }>();

  for (const p of triees) {
    if (!familles.has(p.famille)) familles.set(p.famille, { pages: 0, defauts: new Map() });
    familles.get(p.famille)!.pages += 1;
    const titre = propre(p.titre);
    const description = propre(p.description);

    if (!titre) ajouter(familles, p.famille, "titre_absent", p.chemin);
    else if (longueur(titre) < TITRE_MIN || longueur(titre) > TITRE_MAX)
      ajouter(familles, p.famille, "titre_longueur", p.chemin);
    if (!description) ajouter(familles, p.famille, "description_absente", p.chemin);
    else if (longueur(description) < DESCRIPTION_MIN || longueur(description) > DESCRIPTION_MAX)
      ajouter(familles, p.famille, "description_longueur", p.chemin);
    if (doublons.titres.has(p.id)) ajouter(familles, p.famille, "titre_en_double", p.chemin);
    if (doublons.descriptions.has(p.id))
      ajouter(familles, p.famille, "description_en_double", p.chemin);
    if (anneePerimee(titre, annee)) ajouter(familles, p.famille, "annee_perimee", p.chemin);
    if (estBourre(titre) || estBourre(p.h1)) ajouter(familles, p.famille, "bourrage", p.chemin);

    if (titre) {
      const g = parGabarit.get(p.gabarit) ?? { famille: p.famille, titres: [], chemins: [] };
      g.titres.push(titre);
      g.chemins.push(p.chemin);
      parGabarit.set(p.gabarit, g);
    }
  }

  const gabarits: GabaritTitre[] = [];
  for (const [gabarit, g] of parGabarit) {
    const modele = modeleCommun(g.titres);
    if (!modele) continue;
    gabarits.push({
      famille: g.famille,
      gabarit,
      modele,
      pages: g.titres.length,
      exemples: g.chemins.slice(0, EXEMPLES_MAX),
    });
  }
  gabarits.sort((a, b) => b.pages - a.pages || a.gabarit.localeCompare(b.gabarit));

  const sortie: Record<string, FamilleMeta> = {};
  for (const [nom, f] of [...familles].sort(([a], [b]) => a.localeCompare(b))) {
    const defauts: Partial<Record<DefautMeta, CompteDefaut>> = {};
    for (const d of DEFAUTS) {
      const c = f.defauts.get(d);
      if (c) defauts[d] = { nombre: c.n, exemples: c.ex };
    }
    sortie[nom] = { pages: f.pages, defauts };
  }
  return {
    version: 1,
    calculeLe: maintenant.toISOString(),
    annee,
    pagesAnalysees: triees.length,
    familles: sortie,
    gabarits: gabarits.slice(0, GABARITS_MAX),
  };
}

/** Clé `ContentGenConfig` de l'instantané (pas de migration : même table que les autres relevés). */
export const CLE_TITRES_DESCRIPTIONS = "seo:titres-descriptions";
/** Au-delà, l'instantané (relevé chaque jour) ne dit plus rien de l'état actuel : il n'est pas lu. */
export const FRAICHEUR_ETAT_TITRES_JOURS = 3;

/** Vrai si l'instantané a été calculé il y a au plus `FRAICHEUR_ETAT_TITRES_JOURS` jours. */
export function etatTitresFrais(
  e: Pick<EtatTitresDescriptions, "calculeLe">,
  maintenant: Date,
): boolean {
  const t = Date.parse(e.calculeLe);
  const age = maintenant.getTime() - t;
  return Number.isFinite(t) && age >= 0 && age <= FRAICHEUR_ETAT_TITRES_JOURS * 86_400_000;
}

/** Relecture défensive de l'instantané : `null` si absent ou d'une forme inconnue (jamais deviné). */
export function lireEtatTitres(v: unknown): EtatTitresDescriptions | null {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (o["version"] !== 1 || typeof o["calculeLe"] !== "string") return null;
  if (typeof o["familles"] !== "object" || o["familles"] === null) return null;
  if (!Array.isArray(o["gabarits"])) return null;
  const familles: Record<string, FamilleMeta> = {};
  for (const [nom, f] of Object.entries(o["familles"] as Record<string, unknown>)) {
    if (typeof f !== "object" || f === null) continue;
    const ff = f as Record<string, unknown>;
    const defauts: Partial<Record<DefautMeta, CompteDefaut>> = {};
    const brut = (ff["defauts"] ?? {}) as Record<string, unknown>;
    for (const d of DEFAUTS) {
      const c = brut[d] as { nombre?: unknown; exemples?: unknown } | undefined;
      if (!c || typeof c.nombre !== "number" || !Number.isFinite(c.nombre)) continue;
      defauts[d] = {
        nombre: c.nombre,
        exemples: Array.isArray(c.exemples)
          ? c.exemples.filter((x): x is string => typeof x === "string").slice(0, EXEMPLES_MAX)
          : [],
      };
    }
    familles[nom] = { pages: typeof ff["pages"] === "number" ? ff["pages"] : 0, defauts };
  }
  const gabarits: GabaritTitre[] = [];
  for (const g of o["gabarits"] as unknown[]) {
    if (typeof g !== "object" || g === null) continue;
    const gg = g as Record<string, unknown>;
    if (typeof gg["gabarit"] !== "string" || typeof gg["modele"] !== "string") continue;
    gabarits.push({
      famille: typeof gg["famille"] === "string" ? gg["famille"] : "autre",
      gabarit: gg["gabarit"],
      modele: gg["modele"],
      pages: typeof gg["pages"] === "number" ? gg["pages"] : 0,
      exemples: Array.isArray(gg["exemples"])
        ? gg["exemples"].filter((x): x is string => typeof x === "string").slice(0, EXEMPLES_MAX)
        : [],
    });
  }
  return {
    version: 1,
    calculeLe: o["calculeLe"],
    annee: typeof o["annee"] === "number" ? o["annee"] : 0,
    pagesAnalysees: typeof o["pagesAnalysees"] === "number" ? o["pagesAnalysees"] : 0,
    familles,
    gabarits: gabarits.slice(0, GABARITS_MAX),
  };
}

type PrismaTitres = {
  siteRoute: {
    findMany: (args: {
      where: Record<string, unknown>;
      select: Record<string, boolean>;
    }) => Promise<
      Array<{
        id: string;
        pathPattern: string;
        pathRendered: string | null;
        section: string | null;
        category: string | null;
        metaTitle: string | null;
        metaDescription: string | null;
        h1: string | null;
      }>
    >;
  };
  siteRouteAnomaly: {
    findMany: (args: {
      where: Record<string, unknown>;
      select: Record<string, boolean>;
    }) => Promise<Array<{ siteRouteId: string; type: string }>>;
  };
  contentGenConfig: {
    upsert: (args: {
      where: { key: string };
      create: { key: string; value: never };
      update: { value: never };
    }) => Promise<unknown>;
  };
};

/** Interrupteur : sous `CONTENT_PILOTAGE_ALERTES` (existant), éteint sauf `"true"` exact. */
export function titresDescriptionsActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["CONTENT_PILOTAGE_ALERTES"] === "true";
}

/**
 * Relevé quotidien (appelé par le worker d'anomalies APRÈS ses propres écritures) : lit les pages
 * publiques déjà inspectées qui répondent 200, les doublons déjà posés par le détecteur, et range
 * l'instantané. Aucune écriture sur le site, aucun appel réseau.
 */
export async function releverTitresDescriptions(
  prisma: PrismaTitres,
  maintenant: Date,
): Promise<EtatTitresDescriptions> {
  const lignes = await prisma.siteRoute.findMany({
    where: {
      visibility: "public",
      removedAt: null,
      NOT: { pathPattern: { endsWith: FIN_TELECHARGEMENT } },
      status: "live",
      httpStatus: 200,
      lastInspectedAt: { not: null },
    },
    select: {
      id: true,
      pathPattern: true,
      pathRendered: true,
      section: true,
      category: true,
      metaTitle: true,
      metaDescription: true,
      h1: true,
    },
  });
  const anomalies = await prisma.siteRouteAnomaly.findMany({
    where: {
      resolvedAt: null,
      type: { in: ["duplicate_meta_title", "duplicate_meta_description"] },
    },
    select: { siteRouteId: true, type: true },
  });
  const doublons: DoublonsLus = {
    titres: new Set(
      anomalies.filter((a) => a.type === "duplicate_meta_title").map((a) => a.siteRouteId),
    ),
    descriptions: new Set(
      anomalies.filter((a) => a.type === "duplicate_meta_description").map((a) => a.siteRouteId),
    ),
  };
  const etat = analyserTitresDescriptions(
    lignes.map((l) => ({
      id: l.id,
      chemin: l.pathRendered ?? l.pathPattern,
      gabarit: l.pathPattern,
      famille: l.category ?? l.section ?? "autre",
      titre: l.metaTitle,
      description: l.metaDescription,
      h1: l.h1,
    })),
    doublons,
    maintenant,
  );
  const value = JSON.parse(JSON.stringify(etat)) as never;
  await prisma.contentGenConfig.upsert({
    where: { key: CLE_TITRES_DESCRIPTIONS },
    create: { key: CLE_TITRES_DESCRIPTIONS, value },
    update: { value },
  });
  return etat;
}
