/**
 * Motifs d'exclusion de Google : dictionnaire « texte de motif → code canonique ». PUR.
 *
 * Partagé par l'import des exports « Pages » (libellés FRANÇAIS du CSV) et par l'inspection d'URL
 * (`coverageState` ANGLAIS de l'API) : le même motif donne le MÊME code, quelle que soit la langue.
 * Un motif inconnu n'est jamais deviné : `autre:<texte brut tronqué à 100>`.
 *
 * ⚠️ Les libellés viennent de la documentation Google et de l'interface : à aligner sur un export réel
 * (fixture à fournir par Will). La reconnaissance est tolérante (casse, accents, ponctuation).
 */

export const CODES_MOTIF = [
  "indexe",
  "explore_non_indexe",
  "detecte_non_indexe",
  "noindex",
  "introuvable_404",
  "soft_404",
  "redirection",
  "robots_txt",
  "canonique_ok",
  "doublon_sans_canonique",
  "doublon_canonique_google",
  "erreur_5xx",
  "erreur_4xx",
  "acces_interdit_403",
  "non_autorisee_401",
  "inconnue_google",
  "indexe_bloque_robots",
  "erreur_redirection",
  "indexe_sans_contenu",
  "bloque_outil_suppression",
] as const;
export type CodeMotif = (typeof CODES_MOTIF)[number];

export const PREFIXE_AUTRE = "autre:";
export const AUTRE_MAX = 100;

/** Libellés français de la Search Console (Will les reconnaît). */
export const LIBELLES_MOTIF: Readonly<Record<CodeMotif, string>> = {
  indexe: "Indexée",
  explore_non_indexe: "Explorée, actuellement non indexée",
  detecte_non_indexe: "Détectée, actuellement non indexée",
  noindex: "Exclue par la balise « noindex »",
  introuvable_404: "Introuvable (404)",
  soft_404: "Soft 404",
  redirection: "Page avec redirection",
  robots_txt: "Bloquée par le fichier robots.txt",
  canonique_ok: "Autre page avec balise canonique correcte",
  doublon_sans_canonique: "Doublon sans URL canonique sélectionnée par l'utilisateur",
  doublon_canonique_google: "Doublon : Google a choisi une URL canonique différente",
  erreur_5xx: "Erreur de serveur (5xx)",
  erreur_4xx: "Bloquée en raison d'un autre problème 4xx",
  acces_interdit_403: "Bloquée en raison d'une interdiction d'accès (403)",
  non_autorisee_401: "Bloquée en raison d'une requête non autorisée (401)",
  inconnue_google: "L'URL est inconnue de Google",
  indexe_bloque_robots: "Indexée malgré le blocage par le fichier robots.txt",
  erreur_redirection: "Erreur de redirection",
  indexe_sans_contenu: "Indexée sans contenu",
  bloque_outil_suppression: "Bloquée par l'outil de suppression de pages",
};

/** Forme comparable : sans accent, minuscules, ponctuation et guillemets en espaces. */
export function normaliserMotif(brut: string): string {
  return brut
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Forme normalisée → code. Les deux langues, y compris les variantes d'espacement de Google. */
const TABLE: ReadonlyArray<readonly [CodeMotif, readonly string[]]> = [
  [
    "indexe",
    [
      "submitted and indexed",
      "indexed not submitted in sitemap",
      "indexed",
      "envoyee et indexee",
      "indexee mais non envoyee dans le sitemap",
      "indexee",
      "page indexee",
    ],
  ],
  [
    "explore_non_indexe",
    [
      "crawled currently not indexed",
      "explorée actuellement non indexee",
      "explore actuellement non indexee",
      "explorees actuellement non indexees",
    ],
  ],
  [
    "detecte_non_indexe",
    [
      "discovered currently not indexed",
      "detectee actuellement non indexee",
      "detectees actuellement non indexees",
      "decouverte actuellement non indexee",
    ],
  ],
  [
    "noindex",
    [
      "excluded by noindex tag",
      "excluded by noindex",
      "exclue par la balise noindex",
      "exclue par la balise no index",
      "exclues par la balise noindex",
      "submitted url marked noindex",
    ],
  ],
  ["introuvable_404", ["not found 404", "introuvable 404", "page introuvable 404"]],
  ["soft_404", ["soft 404", "soft 404 erreur"]],
  ["redirection", ["page with redirect", "page avec redirection", "pages avec redirection"]],
  [
    "robots_txt",
    ["blocked by robots txt", "bloquee par le fichier robots txt", "bloquee par robots txt"],
  ],
  [
    "indexe_bloque_robots",
    [
      "indexed though blocked by robots txt",
      "indexee bien que bloquee par le fichier robots txt",
      "indexee malgre le blocage par le fichier robots txt",
      "indexee mais bloquee par le fichier robots txt",
    ],
  ],
  ["erreur_redirection", ["redirect error", "erreur de redirection"]],
  ["indexe_sans_contenu", ["indexed without content", "indexee sans contenu"]],
  [
    "bloque_outil_suppression",
    [
      "blocked by page removal tool",
      "bloquee par l outil de suppression de pages",
      "bloquee par l outil de suppression d url",
    ],
  ],
  [
    "canonique_ok",
    [
      "alternate page with proper canonical tag",
      "autre page avec balise canonique correcte",
      "autre page avec la balise canonique appropriee",
    ],
  ],
  [
    "doublon_sans_canonique",
    [
      "duplicate without user selected canonical",
      "doublon sans url canonique selectionnee par l utilisateur",
      "doublon l utilisateur n a pas selectionne de page canonique",
      "doublon sans page canonique selectionnee par l utilisateur",
    ],
  ],
  [
    "doublon_canonique_google",
    [
      "duplicate google chose different canonical than user",
      "doublon google a choisi une url canonique differente",
      "doublon google a choisi une url canonique differente de celle de l utilisateur",
      "doublon google a choisi une page canonique differente de celle de l utilisateur",
    ],
  ],
  ["erreur_5xx", ["server error 5xx", "erreur de serveur 5xx", "erreur serveur 5xx"]],
  [
    "erreur_4xx",
    [
      "blocked due to other 4xx issue",
      "bloquee en raison d un autre probleme 4xx",
      "bloquee en raison d un autre probleme de type 4xx",
    ],
  ],
  [
    "acces_interdit_403",
    [
      "blocked due to access forbidden 403",
      "bloquee en raison d une interdiction d acces 403",
      "bloquee en raison d un acces interdit 403",
    ],
  ],
  [
    "non_autorisee_401",
    [
      "blocked due to unauthorized request 401",
      "bloquee en raison d une requete non autorisee 401",
    ],
  ],
  [
    "inconnue_google",
    ["url is unknown to google", "l url est inconnue de google", "url inconnue de google"],
  ],
];

const INDEX: ReadonlyMap<string, CodeMotif> = new Map(
  TABLE.flatMap(([code, textes]) => textes.map((t) => [normaliserMotif(t), code] as const)),
);

/** Code canonique d'un texte de motif (anglais ou français), ou `autre:<brut tronqué>`. */
export function codeMotif(brut: string): string {
  const n = normaliserMotif(brut);
  const trouve = INDEX.get(n);
  if (trouve) return trouve;
  const propre = brut.replace(/\s+/g, " ").trim().slice(0, AUTRE_MAX);
  return `${PREFIXE_AUTRE}${propre}`;
}

export const estCodeConnu = (code: string): code is CodeMotif =>
  (CODES_MOTIF as ReadonlyArray<string>).includes(code);

/** Libellé affichable : connu → français de la Search Console ; `autre:` → le texte brut. */
export function libelleMotif(code: string): string {
  if (estCodeConnu(code)) return LIBELLES_MOTIF[code];
  return code.startsWith(PREFIXE_AUTRE) ? code.slice(PREFIXE_AUTRE.length) : code;
}

export interface EtatsInspection {
  readonly coverageState?: string | null | undefined;
  readonly pageFetchState?: string | null | undefined;
  readonly indexingState?: string | null | undefined;
  readonly robotsTxtState?: string | null | undefined;
}

/** Correspondance `pageFetchState` (API d'inspection) → code canonique. */
const CODE_DEPUIS_FETCH: Readonly<Record<string, CodeMotif>> = {
  SOFT_404: "soft_404",
  REDIRECT_ERROR: "erreur_redirection",
  NOT_FOUND: "introuvable_404",
  BLOCKED_4XX: "erreur_4xx",
  ACCESS_DENIED: "non_autorisee_401",
  ACCESS_FORBIDDEN: "acces_interdit_403",
  SERVER_ERROR: "erreur_5xx",
  BLOCKED_ROBOTS_TXT: "robots_txt",
};

/**
 * Code canonique d'une inspection. PUR. Priorité : (1) le texte de couverture reconnu l'emporte, sauf si
 * `pageFetchState` donne un code précis autre que `robots_txt` (dans ce cas il prime : `indexe_bloque_robots`
 * reste donc reconnu quand le blocage robots.txt est signalé) ; (2) sinon `pageFetchState` connu ;
 * (3) sinon texte de couverture inconnu → `autre:<brut>`. Couverture vide ET `pageFetchState` absent de la
 * table (SUCCESSFUL, UNSPECIFIED, INTERNAL_CRAWL_ERROR…) : `null`, Google n'a rien dit de décisif et
 * l'appelant ne doit pas écraser un motif connu.
 */
export function motifDepuisInspection(e: EtatsInspection): string | null {
  const fetch = (e.pageFetchState ?? "").trim().toUpperCase();
  const code = CODE_DEPUIS_FETCH[fetch];
  const couverture = e.coverageState?.trim() ?? "";
  if (couverture) {
    const depuisTexte = codeMotif(couverture);
    // Le texte de couverture reconnu est plus précis que « BLOCKED_ROBOTS_TXT » (indexée malgré le blocage).
    if (!depuisTexte.startsWith(PREFIXE_AUTRE) && (code === undefined || code === "robots_txt")) {
      return depuisTexte;
    }
  }
  if (code) return code;
  if (couverture) return codeMotif(couverture);
  return null;
}
