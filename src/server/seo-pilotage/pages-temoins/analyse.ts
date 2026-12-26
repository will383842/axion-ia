/**
 * G6 · Relevé d'une page témoin et comparaison avant / après une mise en ligne. PUR, aucun réseau.
 * Aucune lecture de balises ici : robots et canonique viennent du contrôle après publication, titre et
 * types JSON-LD de la sonde « ce que voient les robots ».
 */
import { analyserHtml, decoderEntitesHtml } from "../controle-publication/analyse";
import { analyserVue } from "../sondes/rendu";
import {
  EXEMPLES_MAX,
  GENRES_ECART,
  type Comparaison,
  type Ecart,
  type GenreEcart,
  type PageTemoin,
} from "./types";

function cheminDe(url: string): string | null {
  try {
    const u = new URL(decoderEntitesHtml(url.trim()));
    return u.pathname.length > 1 ? u.pathname.replace(/\/+$/, "") : u.pathname;
  } catch {
    return null;
  }
}

export interface ReponseTemoin {
  readonly statut: number;
  readonly enTeteRobots: string | null;
  readonly corps: string;
}

/** Ce qu'on retient d'une réponse ; `null` (réseau, délai) → `s: null`. */
export function releverPage(reponse: ReponseTemoin | null, url: string): PageTemoin {
  const vide = { t: "", c: null, n: false, j: [] };
  if (reponse === null) return { s: null, ...vide };
  if (reponse.statut !== 200 || reponse.corps === "") return { s: reponse.statut, ...vide };
  const a = analyserHtml(reponse.corps, reponse.enTeteRobots);
  const v = analyserVue(reponse.corps, url);
  return {
    s: reponse.statut,
    t: v.titre.slice(0, 200),
    c: a.canonique === null ? null : cheminDe(a.canonique),
    n: a.noindex,
    j: [...new Set(v.jsonld.split(",").filter(Boolean))],
  };
}

/**
 * Régressions d'UNE page. Une page illisible avant ou après (délai, bascule de conteneur) n'en est
 * PAS une : on ne sait rien d'elle. Un titre retouché ou un type JSON-LD ajouté non plus.
 */
export function ecartsDePage(avant: PageTemoin, apres: PageTemoin): GenreEcart[] {
  if (avant.s !== 200 || apres.s === null) return [];
  if (apres.s !== 200) return ["statut"];
  const g: GenreEcart[] = [];
  if (!avant.n && apres.n) g.push("robots");
  if (avant.c !== null && apres.c !== avant.c) g.push("canonique");
  if (avant.j.some((t) => !apres.j.includes(t))) g.push("jsonld");
  if (avant.t !== "" && apres.t === "") g.push("titre_vide");
  return g;
}

/** Compare deux relevés sur les pages communes. Le nombre de régressions est celui des PAGES. */
export function comparer(
  avant: Readonly<Record<string, PageTemoin>>,
  apres: Readonly<Record<string, PageTemoin>>,
): Comparaison {
  const parGenre = Object.fromEntries(GENRES_ECART.map((g) => [g, 0])) as Record<
    GenreEcart,
    number
  >;
  const exemples: Ecart[] = [];
  const touchees: string[] = [];
  let comparees = 0;
  for (const chemin of Object.keys(apres).sort()) {
    const a = avant[chemin];
    const b = apres[chemin]!;
    if (!a || b.s === null) continue;
    comparees += 1;
    const genres = ecartsDePage(a, b);
    if (genres.length > 0) touchees.push(chemin);
    for (const genre of genres) {
      parGenre[genre] += 1;
      if (exemples.length < EXEMPLES_MAX) exemples.push({ chemin, genre });
    }
  }
  return { comparees, parGenre, regressions: touchees.length, touchees, exemples };
}
