/**
 * Analyse PURE d'une page publiée (V5-1) : balise et en-tête robots, canonique, JSON-LD.
 * Les entités HTML sont décodées AVANT toute comparaison d'URL (`&amp;` du HTML = `&` de l'adresse) :
 * la fausse alerte « 20 URL galerie à canonique ≠ URL » du 07/12 venait d'un `&amp;` non décodé.
 */
import type { DefautPublication } from "./types";

export function decoderEntitesHtml(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

/** Forme comparable d'une adresse : décodée, sans ancre, sans barre finale (hors racine). */
export function normaliserUrl(url: string): string | null {
  try {
    const u = new URL(decoderEntitesHtml(url.trim()));
    const chemin = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, "") : u.pathname;
    return `${u.protocol}//${u.host.toLowerCase()}${chemin}${u.search}`;
  } catch {
    return null;
  }
}

function attribut(balise: string, nom: string): string | null {
  const m = new RegExp(`\\b${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(balise);
  return m ? (m[1] ?? m[2] ?? null) : null;
}

export interface AnalysePublication {
  readonly noindex: boolean;
  readonly canonique: string | null;
  readonly jsonLdBlocs: number;
  readonly jsonLdIllisibles: number;
}

export function analyserHtml(html: string, enTeteRobots: string | null): AnalysePublication {
  let robots: string | null = null;
  let canonique: string | null = null;
  for (const b of html.match(/<(?:meta|link)\b[^>]*>/gi) ?? []) {
    if (/^<meta/i.test(b) && attribut(b, "name")?.toLowerCase() === "robots") {
      robots ??= attribut(b, "content");
    } else if (/^<link/i.test(b) && attribut(b, "rel")?.toLowerCase() === "canonical") {
      canonique ??= attribut(b, "href");
    }
  }
  const jetons = `${robots ?? ""},${enTeteRobots ?? ""}`
    .toLowerCase()
    .split(",")
    .map((t) => t.trim());
  let blocs = 0;
  let illisibles = 0;
  for (const m of html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    blocs += 1;
    try {
      JSON.parse(m[1] ?? "");
    } catch {
      illisibles += 1;
    }
  }
  return {
    noindex: jetons.includes("noindex") || jetons.includes("none"),
    canonique: canonique === null ? null : decoderEntitesHtml(canonique),
    jsonLdBlocs: blocs,
    jsonLdIllisibles: illisibles,
  };
}

export interface EntreeVerdict {
  readonly statut: number | null;
  readonly analyse: AnalysePublication | null;
  readonly url: string;
  readonly robotsAttendu?: "index" | "noindex" | undefined;
  /** `true`/`false` : présence dans le plan ; `null` : plan illisible (aucun défaut inventé). */
  readonly dansPlan: boolean | null;
}

/** Pur : liste des défauts. Rien n'est inventé quand une source manque. */
export function verdictPublication(e: EntreeVerdict): DefautPublication[] {
  if (e.statut === null) return ["page_illisible"];
  if (e.statut !== 200) return ["statut_non_200"];
  if (e.analyse === null) return ["page_illisible"];
  const d: DefautPublication[] = [];
  const a = e.analyse;
  if (e.robotsAttendu === "index" && a.noindex) d.push("robots_inattendu");
  if (e.robotsAttendu === "noindex" && !a.noindex) d.push("robots_inattendu");
  if (e.dansPlan !== null) {
    if (!a.noindex && !e.dansPlan) d.push("indexable_hors_plan");
    if (a.noindex && e.dansPlan) d.push("noindex_dans_plan");
  }
  if (a.canonique === null) d.push("canonique_absente");
  else if (normaliserUrl(a.canonique) !== normaliserUrl(e.url)) d.push("canonique_differente");
  if (a.jsonLdIllisibles > 0) d.push("jsonld_illisible");
  else if (a.jsonLdBlocs === 0 && !a.noindex) d.push("jsonld_absent");
  return d;
}
