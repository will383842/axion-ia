import { preparerCorpsAnalyse } from "@/lib/blog/analyse";
import { marquerEncadres } from "@/lib/blog/guide";
import { howToDesEtapes, texteLisible } from "@/lib/seo/gabarits-articles-jsonld";
import { abaisserH1 } from "@/server/content-gen/blog/transformations";
import type { PreparerGabarit2027 } from "./types";

export const FEUILLE_GUIDE_2027 = "blog-gabarit-guide";

/** Le HowTo n'est émis qu'à partir de trois étapes visibles. */
const ETAPES_MIN_HOWTO = 3;

const RE_H2 = /<h2\b((?:\s[^>]*)?)>([\s\S]*?)<\/h2>/gi;
const RE_ETAPE = /^\s*(?:Étape|Step)\s+\d+\b/i;
const RE_A_VERIFIER = /^\s*À\s+vérifier\b/i;
const RE_ID = /\bid\s*=\s*["']([^"']+)["']/i;

interface Titre {
  debut: number;
  fin: number;
  attrs: string;
  inner: string;
  texte: string;
}

const lister = (html: string): Titre[] =>
  [...html.matchAll(RE_H2)].map((m) => ({
    debut: m.index ?? 0,
    fin: (m.index ?? 0) + m[0].length,
    attrs: m[1] ?? "",
    inner: m[2] ?? "",
    texte: texteLisible(m[2] ?? ""),
  }));

interface Etape {
  titre: string;
  corps: string;
}

/**
 * Les `<h2>` « Étape n : … » du générateur deviennent des `<li>` d'une liste ordonnée, chaque
 * titre passant en `<h3 id="etape-n">` ; le texte n'est ni réécrit ni déplacé. Les étapes
 * consécutives forment une seule `<ol>`. La section « À vérifier… » devient un encadré.
 */
function habillerEtapes(html: string): { html: string; etapes: Etape[] } {
  const h2s = lister(html);
  const etapes: Etape[] = [];
  let sortie = "";
  let curseur = 0;
  let ouverte = false;
  h2s.forEach((h, i) => {
    const finSection = h2s[i + 1]?.debut ?? html.length;
    const estEtape = RE_ETAPE.test(h.texte);
    if (!estEtape) {
      const ferme = ouverte ? "</ol>" : "";
      ouverte = false;
      if (RE_A_VERIFIER.test(h.texte)) {
        const id = RE_ID.exec(h.attrs)?.[1] ?? `a-verifier-${i + 1}`;
        const attrs = RE_ID.test(h.attrs) ? h.attrs : `${h.attrs} id="${id}"`;
        sortie +=
          html.slice(curseur, h.debut) +
          ferme +
          `<section class="g-ver" aria-labelledby="${id}"><h2${attrs}>${h.inner}</h2>` +
          html.slice(h.fin, finSection) +
          `</section>`;
        curseur = finSection;
      } else if (ferme) {
        sortie += html.slice(curseur, h.debut) + ferme;
        curseur = h.debut;
      }
      return;
    }
    const n = etapes.length + 1;
    const corps = html.slice(h.fin, finSection);
    etapes.push({ titre: h.texte, corps });
    const ancienId = RE_ID.exec(h.attrs)?.[1];
    const ancre = ancienId && ancienId !== `etape-${n}` ? `<span id="${ancienId}"></span>` : "";
    sortie +=
      html.slice(curseur, h.debut) +
      (ouverte ? "" : '<ol class="g-et">') +
      `<li>${ancre}<h3 id="etape-${n}">${h.inner}</h3>${corps}</li>`;
    ouverte = true;
    curseur = finSection;
  });
  sortie += html.slice(curseur) + (ouverte ? "</ol>" : "");
  return { html: sortie, etapes };
}

/**
 * Gabarit « Guide » : étapes numérotées, encadré « À vérifier », `HowTo` seulement à trois
 * étapes ou plus (nom, texte, url `#etape-n` ; ni durée ni coût, rien d'inventé).
 */
export const preparerGuide2027: PreparerGabarit2027 = ({ html, titre, pageUrl }) => {
  const { html: avecEtapes, etapes } = habillerEtapes(abaisserH1(html));
  const { avant, apres } = preparerCorpsAnalyse(marquerEncadres(avecEtapes), {
    ancreLabel: (t) => `Lien vers la section « ${t} »`,
    relanceLibelle: "Dans la suite :",
    retourLibelle: "Revenir au sommaire",
    ancreSommaire: "sommaire",
  });
  const blocs: { type: "html"; html: string }[] = [{ type: "html", html: avant }];
  if (apres !== "") blocs.push({ type: "html", html: apres });

  const howTo =
    etapes.length >= ETAPES_MIN_HOWTO
      ? howToDesEtapes({
          pageUrl,
          locale: "fr",
          nom: titre,
          etapes: etapes.map((e, i) => ({ ancre: `etape-${i + 1}`, titre: e.titre })),
          sections: etapes.map((e) => e.corps),
        })
      : null;
  return {
    blocs,
    jsonLdEnPlus: howTo ? [howTo] : [],
    feuille: FEUILLE_GUIDE_2027,
    ...(apres === "" ? {} : { pointEncart: 1 }),
  };
};
