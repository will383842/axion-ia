// Liens de la console contenus (module PUR : aucun import, utilisable partout).
//
// Le préfixe d'administration n'est JAMAIS écrit ici : il arrive en argument, depuis
// `params.adminPrefix` de la page ou du layout (qui l'a déjà contrôlé).

/** Les six pages de la console, dans l'ordre du menu. */
export const PAGES_CONSOLE = [
  "accueil",
  "relire",
  "campagnes",
  "calendrier",
  "publies",
  "reglages",
] as const;

export type PageConsole = (typeof PAGES_CONSOLE)[number];

/** Chemin (sans préfixe de langue) de chaque page, sous `/<adminPrefix>/contenus`. */
const SEGMENT_PAGE: Readonly<Record<PageConsole, string>> = {
  accueil: "",
  relire: "/relire",
  campagnes: "/campagnes",
  calendrier: "/calendrier",
  publies: "/publies",
  reglages: "/reglages",
};

/** Racine de la console contenus : `/fr/<adminPrefix>/contenus`. */
export function racineConsole(adminPrefix: string): string {
  return `/fr/${adminPrefix}/contenus`;
}

/**
 * Lien vers une page de la console. `query` : paires clé/valeur ajoutées en `?…` (les valeurs
 * `undefined` ou vides sont ignorées, tout est encodé). `ancre` : fragment sans `#`.
 */
export function lienConsole(
  adminPrefix: string,
  page: PageConsole,
  query?: Readonly<Record<string, string | number | undefined>>,
  ancre?: string,
): string {
  return `${racineConsole(adminPrefix)}${SEGMENT_PAGE[page]}${suite(query, ancre)}`;
}

/** `?…#…` d'un lien : valeurs vides ignorées, tout encodé. */
function suite(
  query?: Readonly<Record<string, string | number | undefined>>,
  ancre?: string,
): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v === undefined || v === "") continue;
    params.set(k, String(v));
  }
  const qs = params.toString();
  return `${qs ? `?${qs}` : ""}${ancre ? `#${ancre}` : ""}`;
}

/** Fiche d'une campagne : `/fr/<adminPrefix>/contenus/campagnes/<id>`. */
export function lienCampagne(
  adminPrefix: string,
  id: string,
  query?: Readonly<Record<string, string | number | undefined>>,
  ancre?: string,
): string {
  return `${racineConsole(adminPrefix)}/campagnes/${encodeURIComponent(id)}${suite(query, ancre)}`;
}

/** Les six pages ouvertes depuis les cartes de Réglages. */
export const PAGES_REGLAGE = [
  "rythme",
  "mots-cles",
  "sources",
  "photos",
  "connaissances",
  "phrases",
] as const;

export type PageReglage = (typeof PAGES_REGLAGE)[number];

/** Page d'un réglage : `/fr/<adminPrefix>/contenus/reglages/<nom>`. */
export function lienReglage(
  adminPrefix: string,
  nom: PageReglage,
  query?: Readonly<Record<string, string | number | undefined>>,
  ancre?: string,
): string {
  return `${racineConsole(adminPrefix)}/reglages/${nom}${suite(query, ancre)}`;
}

/** Les trois sortes de fiche : `a-` article publié, `j-` écrit à relire, `s-` sujet prévu. */
export type GenreCle = "a" | "j" | "s";

export interface CleFiche {
  readonly genre: GenreCle;
  /** Identifiant brut : id d'article, id de job ou id de sujet du plan. */
  readonly id: string;
}

/** Construit la clé d'une fiche (`a-<articleId>`, `j-<jobId>`, `s-<idSujet>`). */
export function cleFiche(genre: GenreCle, id: string): string {
  return `${genre}-${id}`;
}

/** Lit une clé de fiche ; `null` si elle n'a pas la forme attendue (la page répond alors 404). */
export function lireCleFiche(cle: string): CleFiche | null {
  const m = /^([ajs])-([A-Za-z0-9_-]{1,64})$/.exec(cle);
  if (!m) return null;
  return { genre: m[1] as GenreCle, id: m[2] as string };
}

/** Lien vers la fiche d'un contenu : `/fr/<adminPrefix>/contenus/article/<cle>`. */
export function lienFiche(adminPrefix: string, cle: string): string {
  return `${racineConsole(adminPrefix)}/article/${encodeURIComponent(cle)}`;
}

/** Retour vers la console Axion-IA.com : `/fr/<adminPrefix>`. */
export function lienConsoleAxion(adminPrefix: string): string {
  return `/fr/${adminPrefix}`;
}

/**
 * Lit la clé telle qu'elle arrive dans l'adresse. Un « % » mal formé lève une URIError à
 * `decodeURIComponent` : ici, c'est une clé invalide (`null`), jamais une exception.
 */
export function lireCleFicheUrl(brute: string): CleFiche | null {
  try {
    return lireCleFiche(decodeURIComponent(brute));
  } catch {
    return null;
  }
}

/** Fiche d'une campagne dans la console Axion-IA.com : `/fr/<adminPrefix>/content-gen/coverage/<id>`. */
export function lienCampagneAxion(adminPrefix: string, id: string): string {
  return `/fr/${adminPrefix}/content-gen/coverage/${encodeURIComponent(id)}`;
}

/** Assistant de création d'une campagne (console Axion-IA.com) : `/fr/<adminPrefix>/content-gen/campaigns/new`. */
export function lienNouvelleCampagneAxion(adminPrefix: string): string {
  return `/fr/${adminPrefix}/content-gen/campaigns/new`;
}
