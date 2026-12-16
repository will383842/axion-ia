/**
 * G6 · Analyse PURE d'une page témoin et comparaison avant / après une mise en ligne. Aucun réseau.
 * Réutilise l'analyse du contrôle après publication (robots, canonique, JSON-LD) : une seule lecture
 * des balises dans le dépôt.
 */
import { analyserHtml, decoderEntitesHtml } from "../controle-publication/analyse";
import {
  EXEMPLES_MAX,
  GENRES_ECART,
  GENRES_REGRESSION,
  type Comparaison,
  type Ecart,
  type GenreEcart,
  type PageTemoin,
} from "./types";

const TITRE_MAX = 200;

export function extraireTitre(html: string): string {
  const m = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m
    ? decoderEntitesHtml(m[1] ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, TITRE_MAX)
    : "";
}

function collecterTypes(noeud: unknown, out: Set<string>, profondeur = 0): void {
  if (profondeur > 6 || noeud === null || typeof noeud !== "object") return;
  if (Array.isArray(noeud)) {
    for (const x of noeud) collecterTypes(x, out, profondeur + 1);
    return;
  }
  const o = noeud as Record<string, unknown>;
  const t = o["@type"];
  if (typeof t === "string") out.add(t);
  else if (Array.isArray(t)) for (const x of t) if (typeof x === "string") out.add(x);
  const graphe = o["@graph"];
  if (graphe !== undefined) collecterTypes(graphe, out, profondeur + 1);
}

/** Types de tous les blocs JSON-LD lisibles de la page (un bloc illisible est ignoré). */
export function extraireTypesJsonLd(html: string): string[] {
  const types = new Set<string>();
  for (const m of html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      collecterTypes(JSON.parse(m[1] ?? ""), types);
    } catch {
      /* bloc illisible : ignoré, le contrôle après publication le signale à part */
    }
  }
  return [...types]
    .map((t) => t.slice(0, 60))
    .sort()
    .slice(0, 12);
}

function cheminDe(url: string): string | null {
  try {
    const u = new URL(decoderEntitesHtml(url.trim()));
    return (u.pathname.length > 1 ? u.pathname.replace(/\/+$/, "") : u.pathname).slice(0, 200);
  } catch {
    return null;
  }
}

/** Ce qu'on retient d'une réponse ; `null` (page illisible) → `s: null`. */
export function releverPage(
  reponse: {
    readonly statut: number;
    readonly enTeteRobots: string | null;
    readonly corps: string;
  } | null,
): PageTemoin {
  if (reponse === null) return { s: null, t: "", c: null, n: false, j: [] };
  if (reponse.statut !== 200 || reponse.corps === "") {
    return { s: reponse.statut, t: "", c: null, n: false, j: [] };
  }
  const a = analyserHtml(reponse.corps, reponse.enTeteRobots);
  return {
    s: reponse.statut,
    t: extraireTitre(reponse.corps),
    c: a.canonique === null ? null : cheminDe(a.canonique),
    n: a.noindex,
    j: extraireTypesJsonLd(reponse.corps),
  };
}

/** Écarts d'UNE page ; rien si la page n'était déjà pas lisible avant (rien à comparer). */
export function ecartsDePage(avant: PageTemoin, apres: PageTemoin): GenreEcart[] {
  // Une page illisible AVANT ou APRÈS (délai de 15 s, réseau, bascule de conteneur, purge Cloudflare) n'est
  // PAS une régression : on ne sait rien d'elle. Elle est comptée à part (`illisibles`), sans alerte.
  // Une réponse reçue en 4xx/5xx, elle, reste un écart de statut.
  if (avant.s === null || apres.s === null) return [];
  const g: GenreEcart[] = [];
  if (avant.s === 200 && apres.s !== 200) return ["statut"];
  if (avant.s !== 200) return [];
  if (!avant.n && apres.n) g.push("robots");
  if (avant.c !== null && apres.c !== avant.c) g.push("canonique");
  if (avant.j.some((t) => !apres.j.includes(t))) g.push("jsonld");
  if (avant.t !== "" && apres.t === "") g.push("titre_vide");
  else if (avant.t !== apres.t) g.push("titre_change");
  return g;
}

/** Compare deux relevés sur les pages communes. Pur. */
export function comparer(
  avant: Readonly<Record<string, PageTemoin>>,
  apres: Readonly<Record<string, PageTemoin>>,
): Comparaison {
  const parGenre = Object.fromEntries(GENRES_ECART.map((g) => [g, 0])) as Record<
    GenreEcart,
    number
  >;
  const exemples: Ecart[] = [];
  let comparees = 0;
  let illisibles = 0;
  for (const chemin of Object.keys(apres).sort()) {
    const a = avant[chemin];
    const b = apres[chemin];
    if (!a || !b) continue;
    if (b.s === null && a.s !== null) {
      illisibles += 1;
      continue;
    }
    comparees += 1;
    for (const genre of ecartsDePage(a, b)) {
      parGenre[genre] += 1;
      if (GENRES_REGRESSION.includes(genre) && exemples.length < EXEMPLES_MAX) {
        exemples.push({ chemin, genre });
      }
    }
  }
  // Une page peut cumuler plusieurs écarts : le nombre de régressions est celui des PAGES touchées.
  const touchees = new Set<string>();
  for (const chemin of Object.keys(apres)) {
    const a = avant[chemin];
    const b = apres[chemin];
    if (a && b && ecartsDePage(a, b).some((g) => GENRES_REGRESSION.includes(g)))
      touchees.add(chemin);
  }
  return { comparees, illisibles, parGenre, regressions: touchees.size, exemples };
}
