/**
 * Enrichissements éditoriaux pour `/connaissances/[slug]` (AEO/GEO).
 *
 * Fonctions PURES, sans dépendance DOM (parse regex linéaire — cohérent avec
 * `sanitizeTiptapHtml`). Toutes dégradent proprement (`null` / `[]`) quand rien
 * n'est détecté : garde-fou anti-doorway → une entrée thin reste thin, on ne
 * fabrique jamais de richesse artificielle.
 *
 * ⚠️ Contrat d'usage côté page :
 *  - `extractKeyFact` / `extractSources` lisent le **body brut** (`entry.body`),
 *    car `sanitizeTiptapHtml` strippe TOUS les attributs (dont `href`) → les
 *    sources ne sont récupérables qu'avant sanitize.
 *  - `buildToc` opère sur le **body sanitisé** (les `id` injectés doivent
 *    matcher le HTML réellement rendu).
 */

// ============================================================
// 1. Chiffre-clé (encart "qui claque" — entrées fact / industry_use_case)
// ============================================================

export interface KeyFact {
  /** Le chiffre brut, normalisé pour l'affichage géant (ex: "19 %", "×4", "2,5 milliards"). */
  readonly value: string;
  /** Phrase porteuse nettoyée (contexte sous le chiffre). */
  readonly context: string;
  /** Source citée si détectée dans le titre/excerpt (sinon null → carte sans source). */
  readonly source: string | null;
}

/** Types KB éligibles à l'encart chiffre-clé (énoncés factuels). */
const KEY_FACT_TYPES: ReadonlySet<string> = new Set(["fact", "industry_use_case"]);

// Cœur numérique FR : milliers séparés par espace (fine \u202f / insécable \u00a0)
// ou point ; décimale virgule/point. Jamais au milieu d'un mot ou d'un autre nombre.
// Groupes stricts : « En 2021 135 salariés » se lit « 135 », jamais « 2021 135 ».
const NUM =
  "(?<![\\p{L}\\d.,])((?:\\d{1,3}(?:[\\s.\\u00a0\\u202f]\\d{3}(?!\\d))+|\\d{1,4})(?:[.,]\\d+)?)";
/** Fin d'unité : ni lettre ni chiffre derrière (`\b` ignore les lettres accentuées). */
const FIN = "(?![\\p{L}\\d])";

/** Valeur d'un nombre écrit à la française (« 1 500 », « 2,5 »). */
function lireNombre(brut: string): number {
  return Number(brut.replace(/[\s.](?=\d{3}(?!\d))/g, "").replace(",", "."));
}

/**
 * Unité reconnue ET accordée : singulier sous 2, pluriel à partir de 2. Un extrait coupé
 * au milieu d'un mot donne « 4 heure » : ce n'est pas une unité, donc pas de grand chiffre.
 */
function bienAccorde(nombre: string, unite: string): boolean {
  if (/^(?:mois|[^\p{L}]|[kM]€|Md€|pts|USD)$/iu.test(unite)) return true;
  return /s$/i.test(unite) === lireNombre(nombre) >= 2;
}

/** « 1 à 3 jours », « 15-25 % », « entre 10 et 20 % », « 6, 12 ou 24 mois » : une borne n'a pas de sens seule. */
const BORNE_AVANT = /\d\s?(?:à|ou|-|–)\s?$|entre\s[^.;:]{1,20}\set\s$/iu;
/** « tous les 90 jours », « depuis 30 ans » : une fréquence ou une ancienneté, pas un résultat. */
const FREQUENCE_AVANT = /(?:tou(?:s|tes)\sles|depuis(?:\s(?:près\sde|environ))?)\s?$/iu;
const BORNE_APRES = /^\s?(?:à|-|–)\s?\d/u;
/** « moins de 250 salariés », « > 95 % », « objectif : 95 % » : un seuil ou une cible, pas un résultat constaté. */
const SEUIL_AVANT =
  /(?:[<>≤≥]|(?<!\p{L})(?:(?:moins|plus)\sde|jusqu['’]à|au\s(?:moins|plus)|(?:visée?s?|objectifs?|cibles?)(?:\s?:|\sde|\sà)?))\s?$/iu;
/** « 10 salariés ou plus », « 95 % visé ». */
const SEUIL_APRES = /^\s(?:(?:ou|et)\s(?:plus|moins)|visée?s?)(?!\p{L})/iu;
/** Fin de phrase : ponctuation, espace, puis une majuscule, un guillemet ou un chiffre. */
const FIN_DE_PHRASE = /[.?!…]\s+(?=[\p{Lu}«\d])/gu;

interface Lecture {
  readonly m: RegExpMatchArray;
  readonly avant: string;
}

/**
 * Matchers essayés DANS L'ORDRE (le plus "parlant" d'abord). `format` reçoit le
 * match et reconstruit la valeur affichée AVEC son unité — sinon "19 %"
 * deviendrait "19" (l'unité EST le sens du chiffre). `format` rend `null` quand
 * le nombre n'a pas de sens seul : on passe alors au nombre suivant.
 */
const VALUE_MATCHERS: ReadonlyArray<{
  readonly re: RegExp;
  readonly format: (l: Lecture) => string | null;
}> = [
  // Pourcentage — signal AEO le plus fort ("19 %", "30%", "12 pour cent").
  {
    re: new RegExp(`${NUM}\\s?(%|‰|pour\\s?cent${FIN})`, "giu"),
    format: ({ m }) => `${m[1]} ${m[2] === "‰" ? "‰" : "%"}`,
  },
  // Multiplicateur préfixé : ×4, x3.5 (ni « Index 2024 », ni les dimensions « 10 x 20 »).
  {
    re: new RegExp(`(?<![\\p{L}\\d])[×x]\\s?(\\d{1,3}(?:[.,]\\d+)?)${FIN}`, "giu"),
    format: ({ m, avant }) => (/\d\s?$/.test(avant) ? null : `×${m[1]}`),
  },
  // Multiplicateur "multiplié par 4" (sans "fois").
  {
    re: new RegExp(`multipli[ée]e?s?\\spar\\s${NUM}${FIN}`, "giu"),
    format: ({ m }) => `×${m[1]}`,
  },
  // Multiplicateur suffixé : "3 fois plus" ("3 fois par semaine" ou "3 fois moins" n'en sont pas).
  {
    re: new RegExp(`${NUM}\\s?fois\\s(?:plus|supérieure?s?)${FIN}`, "giu"),
    format: ({ m }) => `×${m[1]}`,
  },
  // Grande quantité AVEC ce qu'elle compte ("2,5 milliards d'euros"), jamais « 2,3 millions » seul.
  {
    re: new RegExp(
      `${NUM}\\s?(milliards?|millions?|milliers?)\\s?(d['’](?:euros|habitants|emplois)|de\\s(?:dollars|salariés)|€|\\$|USD)${FIN}`,
      "giu",
    ),
    format: ({ m }) => (bienAccorde(m[1] ?? "", m[2] ?? "") ? `${m[1]} ${m[2]} ${m[3]}` : null),
  },
  // Monétaire avec symbole.
  {
    re: new RegExp(`${NUM}\\s?(Md€|M€|k€|€|\\$|euros?|dollars?)${FIN}`, "giu"),
    format: ({ m }) => (bienAccorde(m[1] ?? "", m[2] ?? "") ? `${m[1]} ${m[2]}` : null),
  },
  // Durée ou écart ("12 heures", "3 jours", "6 mois", "2 ans", "8 pts").
  {
    re: new RegExp(
      `${NUM}\\s?(heures?|jours?|semaines?|mois|ans?|années?|minutes?|points?|pts?)${FIN}`,
      "giu",
    ),
    format: ({ m }) => (bienAccorde(m[1] ?? "", m[2] ?? "") ? `${m[1]} ${m[2]}` : null),
  },
  // Population comptée ("155 000 habitants").
  {
    re: new RegExp(`${NUM}\\s?(salariée?s?|habitante?s?|emplois?)${FIN}`, "giu"),
    format: ({ m }) => (bienAccorde(m[1] ?? "", m[2] ?? "") ? `${m[1]} ${m[2]}` : null),
  },
];

// Source explicite dans le titre/excerpt : "(selon X)", "d'après X", "source : X".
const SOURCE_IN_TEXT =
  /(?:selon|d['’]apr[èe]s|source\s*:?|étude\s+(?:de\s+)?)\s+([A-ZÉÀÂÎÔÛ][^.,;:()<]{2,60})/u;

/** Vrai si ce chiffre est une borne de fourchette (« 15-25 % », « 1 à 3 jours »). */
const estBorne = (avant: string, apres: string): boolean =>
  BORNE_AVANT.test(avant) || BORNE_APRES.test(apres);

/**
 * Position à partir de laquelle on ne cherche plus : le début de la première phrase dont le premier chiffre est une
 * borne de fourchette. Le chiffre suivant (« 15-25 % … en 24 mois ») ne ferait que le cadre de cette fourchette.
 */
function debutFourchette(text: string): number {
  const debuts = [0, ...[...text.matchAll(FIN_DE_PHRASE)].map((m) => m.index + m[0].length)];
  const chiffres = VALUE_MATCHERS.flatMap(({ re }) => [...text.matchAll(re)]).sort(
    (a, b) => a.index - b.index,
  );
  for (const [i, debut] of debuts.entries()) {
    const fin = debuts[i + 1] ?? text.length;
    const premier = chiffres.find((m) => m.index >= debut && m.index < fin);
    if (!premier) continue;
    const apres = text.slice(premier.index + premier[0].length);
    if (estBorne(text.slice(0, premier.index), apres)) return debut;
  }
  return text.length;
}

/**
 * Extrait un chiffre-clé d'une entrée factuelle pour l'encart vedette.
 * Retourne `null` si le type n'est pas éligible OU si aucun chiffre
 * lisible seul n'est détecté (fallback propre : la page n'affiche alors pas d'encart).
 */
export function extractKeyFact(input: {
  readonly type: string;
  readonly title: string;
  readonly excerpt: string | null;
}): KeyFact | null {
  if (!KEY_FACT_TYPES.has(input.type)) return null;

  // L'excerpt est privilégié comme phrase porteuse (souvent = l'énoncé condensé),
  // mais on cherche le chiffre dans excerpt PUIS titre.
  const candidates = [input.excerpt?.trim(), input.title.trim()].filter((c): c is string =>
    Boolean(c && c.length > 0),
  );

  for (const text of candidates) {
    const limite = debutFourchette(text);
    for (const matcher of VALUE_MATCHERS) {
      for (const m of text.matchAll(matcher.re)) {
        if (m.index >= limite) break;
        const avant = text.slice(0, m.index);
        const apres = text.slice(m.index + m[0].length);
        if (estBorne(avant, apres) || FREQUENCE_AVANT.test(avant)) continue;
        if (SEUIL_AVANT.test(avant) || SEUIL_APRES.test(apres)) continue;
        const brut = matcher.format({ m, avant });
        if (brut === null) continue;
        const value = brut.replace(/\s+/g, " ").trim();
        // Contexte = la phrase porteuse, plafonnée (la carte doit rester lisible).
        const context = text.length > 170 ? `${text.slice(0, 167).trimEnd()}…` : text;
        const srcMatch = SOURCE_IN_TEXT.exec(text);
        const source = srcMatch?.[1] ? srcMatch[1].replace(/\s+/g, " ").trim() : null;
        return { value, context, source };
      }
    }
  }
  return null;
}

// ============================================================
// 2. Sources / références (citabilité GEO/AEO — Article.citation[])
// ============================================================

export interface SourceRef {
  /** Libellé lisible de la source. */
  readonly label: string;
  /** URL externe si présente dans le body brut (sinon null → référence non cliquable). */
  readonly href: string | null;
}

const SITE_HOSTS = new Set(["axion-ia.com", "www.axion-ia.com"]);

/** Lien http(s) externe (≠ Axion-IA.com, ≠ relatif, ≠ ancre). */
function isExternalHttp(href: string): boolean {
  try {
    const u = new URL(href);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    return !SITE_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false; // relatif (/...), ancre (#...), mailto:, tel: → pas une source citable
  }
}

function cleanLabel(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s—–-]+|[\s—–.;,:]+$/g, "")
    .trim();
}

/**
 * Une mention « Source : … » textuelle n'est retenue que si elle ressemble à
 * une source citable : présence d'un nom propre (majuscule), d'une année, ou
 * d'un domaine. Évite de capturer de la prose ("Source : voir ci-dessous").
 */
function looksLikeSource(label: string): boolean {
  return (
    /[A-ZÀ-ÖØ-Þ]/.test(label) || // nom propre / organisme (INSEE, Syntec…)
    /\b(?:19|20)\d{2}\b/.test(label) || // année (2024…)
    /[a-z0-9-]+\.[a-z]{2,}\b/i.test(label) // domaine (insee.fr…)
  );
}

/**
 * Extrait les sources/références citées d'un body Tiptap **BRUT** (pré-sanitize,
 * car `sanitizeTiptapHtml` strippe les `href`). Deux signaux complémentaires :
 *  1. liens `<a href>` externes (deviennent des `CreativeWork` dans le JSON-LD) ;
 *  2. mentions éditoriales « Source(s) : … » / « Référence(s) : … » (souvent
 *     sans lien → référence textuelle, citable mais non cliquable).
 *
 * Retourne `[]` si rien → la section Sources n'est pas rendue (anti-doorway).
 */
export function extractSources(rawBody: string): SourceRef[] {
  const out: SourceRef[] = [];
  const seen = new Set<string>();
  const add = (label: string, href: string | null): void => {
    const clean = cleanLabel(label) || href || "";
    if (clean.length < 3) return;
    const key = (href ?? clean).toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ label: clean, href });
  };

  // 1. Liens externes.
  const A = /<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = A.exec(rawBody)) !== null) {
    const href = (m[1] ?? "").trim();
    if (isExternalHttp(href)) add(m[2] ?? href, href);
  }

  // 2. Mentions « Source(s) : » / « Référence(s) : » (sur le texte aplati pour
  //    ne pas re-capturer le markup). Le « : » est requis → faible faux-positif.
  const flat = rawBody
    .replace(/<\/(p|li|h[1-6]|blockquote|figcaption)>/gi, "\n")
    .replace(/<[^>]*>/g, "");
  const S = /\b(?:sources?|r[ée]f[ée]rences?)\s*:\s+([^\n<]{3,180})/gi;
  while ((m = S.exec(flat)) !== null) {
    const raw = m[1] ?? "";
    if (looksLikeSource(raw)) add(raw, null);
  }

  return out;
}

/**
 * Sous-ensemble citable en JSON-LD `Article.citation[]` (factory attend une
 * `url`) — seules les sources liées (href externe) sont éligibles.
 */
export function sourcesToCitations(
  sources: ReadonlyArray<SourceRef>,
): ReadonlyArray<{ url: string; title: string }> {
  return sources
    .filter((s): s is SourceRef & { href: string } => Boolean(s.href))
    .map((s) => ({ url: s.href, title: s.label }));
}

// ============================================================
// 3. Sommaire (TOC) + ancres + data-speakable (longs guides)
// ============================================================

export interface TocItem {
  readonly id: string;
  readonly text: string;
}

export interface TocResult {
  /** Le HTML (éventuellement enrichi des `id`/`data-speakable` sur les h2). */
  readonly html: string;
  /** Entrées du sommaire (vide si le body n'a pas assez de h2). */
  readonly toc: ReadonlyArray<TocItem>;
}

/** Seuil "long guide" : en deçà, pas de TOC (anti-doorway, entrée thin intacte). */
const TOC_MIN_HEADINGS = 3;

const ACCENTS_MAP: Record<string, string> = {
  à: "a",
  â: "a",
  ä: "a",
  á: "a",
  ã: "a",
  é: "e",
  è: "e",
  ê: "e",
  ë: "e",
  î: "i",
  ï: "i",
  í: "i",
  ô: "o",
  ö: "o",
  ó: "o",
  õ: "o",
  û: "u",
  ü: "u",
  ù: "u",
  ú: "u",
  ç: "c",
  ñ: "n",
  œ: "oe",
  æ: "ae",
};

export function slugifyHeading(text: string): string {
  const base = text
    .toLowerCase()
    .replace(/[àâäáãéèêëîïíôöóõûüùúçñœæ]/g, (c) => ACCENTS_MAP[c] ?? c)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return base || "section";
}

/**
 * Détecte les `<h2>` du body **sanitisé**, leur injecte un `id` (ancre) +
 * `data-speakable="true"` (signal AEO assistants vocaux), et renvoie le
 * sommaire. Si moins de `TOC_MIN_HEADINGS` h2 → HTML inchangé + `toc` vide
 * (pas de sommaire fabriqué sur une entrée courte).
 *
 * ⚠️ À appeler APRÈS `sanitizeTiptapHtml` : les `id` injectés doivent matcher
 * le HTML réellement rendu (le sanitize aurait sinon strippé l'attribut).
 */
export function buildToc(sanitizedHtml: string): TocResult {
  const headings: Array<{ id: string; text: string }> = [];
  const used = new Set<string>();

  // 1er passage : recensement (sans muter), pour décider du seuil.
  const SCAN = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
  let m: RegExpExecArray | null;
  while ((m = SCAN.exec(sanitizedHtml)) !== null) {
    const text = (m[1] ?? "")
      .replace(/<[^>]*>/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!text) continue;
    let id = slugifyHeading(text);
    let n = 2;
    while (used.has(id)) id = `${slugifyHeading(text)}-${n++}`;
    used.add(id);
    headings.push({ id, text });
  }

  if (headings.length < TOC_MIN_HEADINGS) {
    return { html: sanitizedHtml, toc: [] };
  }

  // 2e passage : injection des id/data-speakable dans l'ordre des h2.
  let i = 0;
  const html = sanitizedHtml.replace(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/gi, (full, _attrs, inner) => {
    const text = String(inner)
      .replace(/<[^>]*>/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!text) return full; // h2 vide → on ne lui colle pas d'ancre
    const heading = headings[i++];
    if (!heading) return full;
    return `<h2 id="${heading.id}" data-speakable="true">${inner}</h2>`;
  });

  return { html, toc: headings };
}
