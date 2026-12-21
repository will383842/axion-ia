/**
 * Prépare la sortie d'un job pour la porte qualité. Module PUR : aucune base, aucune file, aucun réseau.
 *
 * Les générateurs habituels n'écrivent ni `primaryKeyword` ni `apportsMarques` : la porte retenait
 * donc tout article, même conforme. Deux familles de gestes, aucune ne touche un critère ni un seuil :
 * - métadonnées ABSENTES complétées à partir du texte (`completerSortiePourPorte`) : un apport n'est
 *   relevé que s'il passe la vérification de B07 ; le verdict reste celui de la porte ;
 * - retouches du texte à la génération (`garantirLiensInternes`, `bornerReponseDirecte`).
 */

import { contexteDuBrouillon } from "../queue/contexte-brouillon";
import { linkPhraseOutsideAnchors } from "../links/anchor-safe-link";
import type { ApportMarque, TypeApport } from "./apports";
import { verifierApport } from "./criteres/apport";
import { cheminInterne, compterMots, liens, nettoyer, texteDe, titres } from "./html";
import { REGLAGES_PAR_DEFAUT } from "./reglages";

const HOTES: ReadonlyArray<string> = ["axion-ia.com", "www.axion-ia.com"];

/** Types d'article dont le texte est retouché à la génération. */
const TYPES_BLOG: ReadonlySet<string> = new Set([
  "blog_article",
  "blog_from_keywords",
  "blog_from_title",
  "blog_from_rss",
]);
export const estArticleDeBlog = (contentType: string): boolean => TYPES_BLOG.has(contentType);

const texte = (v: unknown): string | null =>
  typeof v === "string" && v.trim() !== "" ? v.trim() : null;

/** Début du H2 « Sources » final, sinon la fin du texte : une bibliographie n'est pas un apport. */
function finDuTexte(html: string): number {
  const h2 = titres(html).filter((t) => t.niveau === 2);
  const dernier = h2[h2.length - 1];
  return dernier && /^sources?\b/i.test(dernier.texte) ? dernier.debut : html.length;
}

const RE_BLOC = /<(p|li|blockquote)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi;
/** Exemple présenté comme tel : ni « dans 12 % des cas », ni « en cas de », ni « dans cette situation ». */
const RE_EXEMPLE =
  /(?<!\p{L})(?:par exemple|exemples? (?:type|chiffré|concret|illustratif)s?|exemple\s*:|cas type|situation type|imagin(?:ez|ons)|prenons|prenez)(?!\p{L})/iu;
/** Un point de droit seulement nommé n'est pas un angle : il faut un paragraphe qui le développe. */
const MOTS_MIN_ANGLE = 25;

/**
 * Premier extrait du corps qui passe la vérification de B07, par type. Jamais D (donnée propre).
 * Un paragraphe ne fournit qu'UN type : deux apports demandent deux passages distincts.
 */
export function detecterApports(bodyHtml: string): ApportMarque[] {
  const propre = nettoyer(bodyHtml);
  const corps = propre.slice(0, finDuTexte(propre));
  const trouves = new Map<TypeApport, ApportMarque>();
  for (const m of corps.matchAll(RE_BLOC)) {
    const html = m[2] ?? "";
    const t = texteDe(html);
    for (const type of ["A", "B", "C"] as const) {
      if (trouves.has(type)) continue;
      if (type === "A" && !RE_EXEMPLE.test(t)) continue;
      if (type === "C" && compterMots(t) < MOTS_MIN_ANGLE) continue;
      const apport: ApportMarque = { type, html };
      if (verifierApport(apport, false, HOTES) !== null) continue;
      trouves.set(type, apport);
      break;
    }
  }
  return [...trouves.values()];
}

/** Mot-clé du job : sortie, entrée, contexte de génération, sinon le titre ENTIER (« IA : … » ne réserve pas « IA »). */
export function motClePourPorte(
  sortie: Record<string, unknown>,
  entree: Record<string, unknown> | null | undefined,
): string | null {
  return (
    texte(sortie.primaryKeyword) ??
    texte(entree?.primaryKeyword) ??
    texte(contexteDuBrouillon(sortie).resolvedKeyword) ??
    texte(sortie.title)
  );
}

/** Copie de la sortie avec les métadonnées absentes ; rien de présent n'est modifié. */
export function completerSortiePourPorte(
  sortie: Record<string, unknown>,
  entree: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const motCle = motClePourPorte(sortie, entree);
  const dejaMarques = Array.isArray(sortie.apportsMarques) && sortie.apportsMarques.length > 0;
  const corps = texte(sortie.bodyHtml);
  return {
    ...sortie,
    ...(motCle ? { primaryKeyword: motCle } : {}),
    ...(!dejaMarques && corps ? { apportsMarques: detecterApports(corps) } : {}),
  };
}

export interface EntreeLien {
  readonly url: string;
  readonly keywords: readonly string[];
  readonly exact?: boolean;
}

/** Citer cette offre impose une relecture humaine (`relecture-journee-ia.ts`) : jamais ajoutée d'office. */
const PAGE_JOURNEE_IA = "/journee-ia";

/** Pages sûres du dernier recours (routes fixes du site). */
const LIENS_DE_SECOURS: ReadonlyArray<{ readonly url: string; readonly ancre: string }> = [
  { url: "/formations", ancre: "nos formations à l’IA en entreprise" },
  { url: "/glossaire", ancre: "le glossaire de l’IA" },
  { url: "/blog", ancre: "les autres articles du blog" },
];

const sansLangue = (chemin: string): string => chemin.replace(/^\/fr(?=\/|$)/, "") || "/";

function cheminsLies(html: string): Set<string> {
  return new Set(
    liens(nettoyer(html))
      .map((l) => cheminInterne(l.href, HOTES))
      .filter((c): c is string => c !== null)
      .map(sansLangue),
  );
}

/** Lie la première occurrence dans un paragraphe (jamais un titre, un tableau ni une citation). */
function lierDansParagraphe(html: string, expression: string, url: string): string | null {
  const exclus = [...html.matchAll(/<(table|blockquote)\b[^>]*>[\s\S]*?<\/\1\s*>/gi)].map(
    (m) => [m.index, m.index + m[0].length] as const,
  );
  for (const m of html.matchAll(/<p\b[^>]*>[\s\S]*?<\/p\s*>/gi)) {
    if (exclus.some(([debut, fin]) => m.index >= debut && m.index < fin)) continue;
    const lie = linkPhraseOutsideAnchors(m[0], expression, url);
    if (lie) return html.slice(0, m.index) + lie + html.slice(m.index + m[0].length);
  }
  return null;
}

/**
 * Au moins `minimum` pages internes distinctes liées : d'abord sur des mots déjà présents dans le
 * texte, sinon par une phrase « Pour aller plus loin » avant les sources. Déjà conforme : inchangé.
 */
export function garantirLiensInternes(
  bodyHtml: string,
  catalogue: ReadonlyArray<EntreeLien>,
  minimum: number = REGLAGES_PAR_DEFAUT.liensInternesMin,
): string {
  if (bodyHtml.trim() === "") return bodyHtml;
  let html = bodyHtml;
  const lies = cheminsLies(html);
  for (const e of catalogue) {
    if (lies.size >= minimum) return html;
    if (e.exact || e.url === "/" || e.url === PAGE_JOURNEE_IA || lies.has(e.url)) continue;
    for (const mot of e.keywords) {
      const suite = lierDansParagraphe(html, mot, e.url);
      if (!suite) continue;
      html = suite;
      lies.add(e.url);
      break;
    }
  }
  if (lies.size >= minimum) return html;
  const ajouts = LIENS_DE_SECOURS.filter((l) => !lies.has(l.url)).slice(0, minimum - lies.size);
  const phrase = `<p>Pour aller plus loin : ${ajouts
    .map((l) => `<a href="${l.url}">${l.ancre}</a>`)
    .join(", ")}.</p>`;
  // Position lue dans le HTML d'origine : `nettoyer` décalerait les indices.
  const h2 = titres(html).filter((t) => t.niveau === 2);
  const dernier = h2[h2.length - 1];
  const ou = dernier && /^sources?\b/i.test(dernier.texte) ? dernier.debut : html.length;
  return `${html.slice(0, ou)}${phrase}${html.slice(ou)}`;
}

export const reponseDirecteTropLongue = (t: string): boolean =>
  compterMots(t) > REGLAGES_PAR_DEFAUT.motsMaxReponseDirecte;

/** Trop longue : retire les dernières phrases entières si le reste garde la longueur voulue. */
export function bornerReponseDirecte(reponse: string): string {
  if (!reponseDirecteTropLongue(reponse)) return reponse;
  const phrases = reponse
    .trim()
    .split(/(?<=[.!?…])(?<!(?<!\p{L})(?:MM?|Dr|St|art|cf|env)\.)\s+(?=[\p{Lu}«])/u);
  while (phrases.length > 1) {
    phrases.pop();
    const court = phrases.join(" ");
    if (reponseDirecteTropLongue(court)) continue;
    return compterMots(court) >= REGLAGES_PAR_DEFAUT.motsMinReponseDirecte ? court : reponse;
  }
  return reponse;
}

/**
 * Méta-description trop longue : ramenée à la dernière coupe PROPRE qui tient dans les bornes de B11
 * (fin de phrase, sinon virgule suivie d'un mot de liaison). Aucune coupe propre : fin de mot + « … » (jamais plus de 160), la
 * porte accepte la fin « … ».
 */
/** Bornes de la coupe propre (alignées sur la porte : 110 à 160, plafond de la colonne VARCHAR(160)). */
const META_MIN = 110;
const META_MAX = 160;

export function bornerMetaDescription(meta: string): string {
  const entier = meta.trim();
  if (entier.length <= META_MAX) return meta;
  const tient = (t: string): boolean => t.length >= META_MIN && t.length <= META_MAX;
  const phrases = [...entier.matchAll(/[.!?](?=\s+[\p{Lu}«])/gu)]
    .map((m) => entier.slice(0, m.index + 1))
    .filter(tient);
  const propositions = [
    ...entier.matchAll(/,(?=\s+(?:et|mais|puis|ou|avec|sans|pour|afin)(?!\p{L}))/gu),
  ]
    .map((m) => `${entier.slice(0, m.index).trimEnd()}.`)
    .filter(tient);
  const propre = phrases.at(-1) ?? propositions.at(-1);
  if (propre) return propre;
  // Aucune coupe propre : fin de mot + « … » (la colonne est un VARCHAR(160), jamais plus).
  const tranche = entier.slice(0, META_MAX - 1);
  const espace = tranche.lastIndexOf(" ");
  const coupe = espace >= META_MIN ? tranche.slice(0, espace) : tranche;
  return `${coupe.replace(/[\s.,;:!?…-]+$/u, "")}…`;
}
