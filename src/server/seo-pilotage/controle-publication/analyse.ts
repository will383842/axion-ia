/**
 * Analyse PURE d'une page publiée (V5-1) : balise et en-tête robots, canonique, JSON-LD.
 * Les entités HTML sont décodées AVANT toute comparaison d'URL (`&amp;` du HTML = `&` de l'adresse) :
 * la fausse alerte « 20 URL galerie à canonique ≠ URL » du 07/12 venait d'un `&amp;` non décodé.
 */
import { estNoeudAnnonce } from "../adaptateur/axion-lib-seo-job-posting-lecture";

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

/** Un BreadcrumbList lu dans le JSON-LD : positions et dernier `item` (adresse), sans interprétation. */
export interface FilLu {
  readonly positions: readonly number[];
  readonly dernierItem: string | null;
}

export interface AnalysePublication {
  readonly noindex: boolean;
  readonly canonique: string | null;
  readonly jsonLdBlocs: number;
  readonly jsonLdIllisibles: number;
  /** Tous les BreadcrumbList du JSON-LD lisible (@graph et tableaux compris). */
  readonly fils: readonly FilLu[];
  /** Nombre de nœuds JobPosting du JSON-LD lisible. */
  readonly annonces: number;
}

const aType = (n: Record<string, unknown>, t: string): boolean => {
  const v = n["@type"];
  return v === t || (Array.isArray(v) && v.includes(t));
};

function adresseItem(item: unknown): string | null {
  if (typeof item === "string") return item;
  if (typeof item === "object" && item !== null) {
    const o = item as Record<string, unknown>;
    for (const k of ["@id", "url"]) if (typeof o[k] === "string") return o[k] as string;
  }
  return null;
}

function lireFil(n: Record<string, unknown>): FilLu {
  const el = Array.isArray(n["itemListElement"]) ? (n["itemListElement"] as unknown[]) : [];
  const lignes = el.filter(
    (e): e is Record<string, unknown> => typeof e === "object" && e !== null,
  );
  const positions = lignes.map((e) => Number(e["position"]));
  const dernier = lignes[lignes.length - 1];
  return { positions, dernierItem: dernier ? adresseItem(dernier["item"]) : null };
}

/** Parcourt un nœud JSON-LD (objet, tableau, @graph) et collecte fils et annonces. */
function parcourir(noeud: unknown, fils: FilLu[], compte: { annonces: number }, prof = 0): void {
  if (prof > 6 || typeof noeud !== "object" || noeud === null) return;
  if (Array.isArray(noeud)) {
    for (const x of noeud) parcourir(x, fils, compte, prof + 1);
    return;
  }
  const o = noeud as Record<string, unknown>;
  if (aType(o, "BreadcrumbList")) fils.push(lireFil(o));
  if (estNoeudAnnonce(o)) compte.annonces += 1;
  if (Array.isArray(o["@graph"])) parcourir(o["@graph"], fils, compte, prof + 1);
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
  const fils: FilLu[] = [];
  const compte = { annonces: 0 };
  for (const m of html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    blocs += 1;
    try {
      parcourir(JSON.parse(m[1] ?? ""), fils, compte);
    } catch {
      illisibles += 1;
    }
  }
  return {
    noindex: jetons.includes("noindex") || jetons.includes("none"),
    canonique: canonique === null ? null : decoderEntitesHtml(canonique),
    jsonLdBlocs: blocs,
    jsonLdIllisibles: illisibles,
    fils,
    annonces: compte.annonces,
  };
}

export interface EntreeVerdict {
  readonly statut: number | null;
  readonly analyse: AnalysePublication | null;
  readonly url: string;
  readonly robotsAttendu?: "index" | "noindex" | undefined;
  /** `true`/`false` : présence dans le plan ; `null` : plan illisible (aucun défaut inventé). */
  readonly dansPlan: boolean | null;
  /**
   * N11. `true` : la page doit porter exactement un fil ; `false` : zéro toléré, plus d'un jamais ;
   * absent : le fil n'est pas contrôlé (comportement V5-1 d'origine).
   */
  readonly filAttendu?: boolean | undefined;
  /** N11. `true` / `false` : annonce attendue / interdite ; absent ou `null` : page hors offres. */
  readonly annonceAttendue?: boolean | null | undefined;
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
  // N11 : seulement sur une page indexable dont le JSON-LD est lisible (sinon `jsonld_*` parle déjà).
  if (!a.noindex && a.jsonLdIllisibles === 0) {
    if (e.filAttendu !== undefined) {
      if (a.fils.length > 1) d.push("fil_double");
      else if (a.fils.length === 0) {
        if (e.filAttendu) d.push("fil_absent");
      } else {
        const f = a.fils[0] as FilLu;
        if (f.positions.length === 0 || f.positions.some((p, i) => p !== i + 1)) {
          d.push("fil_positions");
        } else {
          const cible = normaliserUrl(a.canonique ?? e.url);
          const dernier = f.dernierItem === null ? null : normaliserUrl(f.dernierItem);
          if (dernier === null || dernier !== cible) d.push("fil_dernier_faux");
        }
      }
    }
    if (e.annonceAttendue === true && a.annonces === 0) d.push("annonce_absente");
    if (e.annonceAttendue === false && a.annonces > 0) d.push("annonce_balisee_a_tort");
  }
  return d;
}
