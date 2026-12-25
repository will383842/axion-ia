/**
 * Étapes d'un guide généré, lues dans le HTML du corps : les `<h2>` portant le marqueur
 * `data-section="etape-guide"` (posé par le générateur, issue 4947). Fonction pure : on lui
 * passe le HTML déjà assaini, bloc « Sources » retiré comme la page le fait : c'est le HTML que
 * la page affiche, et le rang de chaque titre y donne son ancre. Un titre du bloc « Sources »
 * n'est jamais une étape.
 * Aucun marqueur : liste vide.
 */

import { buildToc } from "@/lib/knowledge/article-enrich";
import { howToDesEtapes, texteLisible } from "@/lib/seo/gabarits-articles-jsonld";

export interface EtapeAffichee {
  /** Titre tel qu'il est affiché. */
  readonly nom: string;
  /** `id` du `<h2>` dans le corps ; chaîne vide s'il n'en a pas. */
  readonly ancre: string;
  /** `id` du même titre après la pose du sommaire (page v2027, `buildToc`). */
  readonly ancreSommaire: string;
  /** Premier paragraphe affiché de l'étape, à défaut tout son texte. */
  readonly texte: string;
}

// Attributs lus valeur par valeur : un `>` ou un faux marqueur entre guillemets ne trompe pas.
const H2 = /<h2(?=[\s/>])((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/h2\s*>/gi;
const ATTRIBUT = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
/** Une étape s'arrête au titre suivant, ou à une section (bloc « Sources »). */
const FIN_ETAPE = /<(?:h2|section)(?=[\s/>])/i;
const BLOC_SOURCES = /<section\b[^<>]*\bid=["']sources-axion["'][^<>]*>/gi;
const FIN_SECTION = /<\/section\s*>/gi;
const PARAGRAPHE = /<p(?=[\s/>])(?:"[^"]*"|'[^']*'|[^>"'])*>([\s\S]*?)<\/p\s*>/gi;

function attributs(brut: string): ReadonlyMap<string, string> {
  const lus = new Map<string, string>();
  for (const [, nom, a, b, c] of brut.matchAll(ATTRIBUT)) {
    const cle = (nom ?? "").toLowerCase();
    if (!lus.has(cle)) lus.set(cle, a ?? b ?? c ?? "");
  }
  return lus;
}

function texteCourt(section: string): string {
  for (const [, contenu] of section.matchAll(PARAGRAPHE)) {
    const texte = texteLisible(contenu ?? "");
    if (texte) return texte;
  }
  return texteLisible(section);
}

/** Plages `[début, fin[` des blocs « Sources » ; un bloc jamais fermé va jusqu'au bout. */
function plagesSources(html: string): ReadonlyArray<readonly [number, number]> {
  return [...html.matchAll(BLOC_SOURCES)].map((m) => {
    FIN_SECTION.lastIndex = m.index + m[0].length;
    return [m.index, FIN_SECTION.exec(html) ? FIN_SECTION.lastIndex : html.length] as const;
  });
}

export function etapesMarquees(html: string): ReadonlyArray<EtapeAffichee> {
  const titres = [...html.matchAll(H2)];
  const marques = titres.map((m) => attributs(m[1] ?? "").get("data-section") === "etape-guide");
  if (!marques.includes(true)) return [];

  // `buildToc` garde le nombre et l'ordre des `<h2>` : le rang fait le lien.
  const sommaire = [...buildToc(html).html.matchAll(H2)];
  const sources = plagesSources(html);
  return titres.flatMap((m, rang) => {
    if (!marques[rang]) return [];
    if (sources.some(([debut, fin]) => m.index >= debut && m.index < fin)) return [];
    const suite = html.slice(m.index + m[0].length);
    const fin = suite.search(FIN_ETAPE);
    return [
      {
        nom: texteLisible(m[2] ?? ""),
        ancre: attributs(m[1] ?? "").get("id") ?? "",
        ancreSommaire: attributs(sommaire[rang]?.[1] ?? "").get("id") ?? "",
        texte: texteCourt(fin === -1 ? suite : suite.slice(0, fin)),
      },
    ];
  });
}

/** Le texte est déjà lisible : on le protège de la seconde lecture faite par `howToDesEtapes`. */
const protegerTexte = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * `HowTo` des étapes visibles dans le corps ; `null` sous deux étapes, ou si l'une n'a pas
 * d'ancre ou de texte. `ancre` dit quel `id` porte le titre sur la page rendue.
 */
export function howToDesEtapesMarquees(
  page: {
    readonly etapes: ReadonlyArray<EtapeAffichee> | undefined;
    readonly pageUrl: string;
    readonly nom: string;
  },
  ancre: "ancre" | "ancreSommaire",
) {
  const etapes = page.etapes ?? [];
  if (etapes.length < 2 || etapes.some((e) => !e[ancre])) return null;
  return howToDesEtapes({
    pageUrl: page.pageUrl,
    locale: "fr",
    nom: page.nom,
    etapes: etapes.map((e) => ({ ancre: e[ancre], titre: protegerTexte(e.nom) })),
    sections: etapes.map((e) => protegerTexte(e.texte)),
  });
}
