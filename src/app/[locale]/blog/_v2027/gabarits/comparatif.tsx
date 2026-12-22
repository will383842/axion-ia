import { compterMots } from "@/lib/blog/analyse";
import { extraireDuel, marquerCellules, remonterPremierTableau } from "@/lib/blog/comparatif";
import { listeVisible } from "@/lib/seo/gabarits-articles-jsonld";
import { abaisserH1 } from "@/server/content-gen/blog/transformations";
import type { BlocCorps2027, PreparerGabarit2027 } from "./types";

export const FEUILLE_COMPARATIF_2027 = "blog-gabarit-comparatif";

const ANCRE_DE_BASE = "tableau-recapitulatif";
const RE_H2 = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
const RE_PREMIER_P = /<p(\s[^>]*)?>([\s\S]*?)<\/p>/i;

function echapper(texte: string): string {
  return texte
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Première ancre libre : un H2 du corps peut déjà porter « tableau-recapitulatif ». */
function ancreLibre(html: string): string {
  const prise = (a: string) => html.includes(`id="${a}"`) || html.includes(`id='${a}'`);
  let n = 1;
  let ancre = ANCRE_DE_BASE;
  while (prise(ancre) || prise(`${ancre}-titre`)) {
    n += 1;
    ancre = `${ANCRE_DE_BASE}-${String(n)}`;
  }
  return ancre;
}

/** Pose `data-en-bref` sur le premier paragraphe quand il fait 40 à 60 mots (texte inchangé). */
function marquerEnBref(html: string): string {
  if (/\bdata-en-bref\b/.test(html)) return html;
  const m = RE_PREMIER_P.exec(html);
  if (!m) return html;
  const mots = compterMots(m[2] ?? "");
  if (mots < 40 || mots > 60) return html;
  const debut = m.index;
  return `${html.slice(0, debut)}<p data-en-bref${m[1] ?? ""}>${m[2] ?? ""}</p>${html.slice(debut + m[0].length)}`;
}

/** Un `<caption>` est obligatoire : celui de l'article est gardé, sinon il vient du titre. */
function avecLegende(tableau: string, titre: string): string {
  if (/<caption[\s>]/i.test(tableau)) return tableau;
  return tableau.replace(
    /^(<table\b[^>]*>)/i,
    (ouvrante) =>
      `${ouvrante}<caption class="cmp-legende">Comparaison : ${echapper(titre)}</caption>`,
  );
}

function trouverH2(html: string, regle: RegExp): { debut: number; fin: number } | null {
  for (const m of html.matchAll(RE_H2)) {
    const texte = (m[1] ?? "").replace(/<[^>]*>/g, "").trim();
    if (regle.test(texte)) return { debut: m.index ?? 0, fin: (m.index ?? 0) + m[0].length };
  }
  return null;
}

/**
 * Gabarit « Comparatif » : le texte du générateur n'est jamais réécrit. Le face-à-face A / ou / B
 * vient du titre, le premier tableau du corps est remonté sous l'introduction (avec sa légende,
 * les coches Oui / Non / Partiel restant du texte), l'encart du milieu suit « Quand choisir ».
 * Aucun gagnant, aucune note : rien n'est inventé.
 */
export const preparerComparatif2027: PreparerGabarit2027 = ({ html, titre, pageUrl }) => {
  const corps = abaisserH1(html);
  const duel = extraireDuel(titre);
  const extrait = remonterPremierTableau(corps);
  const reste = extrait ? extrait.reste : corps;

  // Introduction (avant le premier H2) puis sections.
  const premierH2 = reste.search(/<h2\b/i);
  const intro = marquerEnBref(premierH2 < 0 ? reste : reste.slice(0, premierH2));
  const sections = premierH2 < 0 ? "" : reste.slice(premierH2);

  const blocs: BlocCorps2027[] = [];
  if (intro.trim() !== "") blocs.push({ type: "html", html: intro });

  if (duel || extrait) {
    blocs.push({
      type: "noeud",
      cle: "neutralite",
      noeud: (
        <p className="cmp-neutre" data-aeo="neutrality">
          <strong>Notre méthode.</strong> Mêmes critères pour les deux, aucun gagnant désigné,
          aucune note, aucun prix.
        </p>
      ),
    });
  }
  if (duel) {
    blocs.push({
      type: "noeud",
      cle: "duel",
      noeud: (
        <div className="cmp-duel" role="group" aria-label="Les deux solutions comparées">
          <p className="cmp-cote">
            <i aria-hidden="true">A</i>
            <span>{duel.a}</span>
          </p>
          <p className="cmp-ou" aria-hidden="true">
            ou
          </p>
          <p className="cmp-cote cmp-cote--b">
            <i aria-hidden="true">B</i>
            <span>{duel.b}</span>
          </p>
        </div>
      ),
    });
  }
  if (extrait) {
    const ancre = ancreLibre(corps);
    const tableau = marquerCellules(avecLegende(extrait.tableau, titre));
    blocs.push({
      type: "noeud",
      cle: "tableau",
      noeud: (
        <section id={ancre} aria-labelledby={`${ancre}-titre`}>
          <h2 id={`${ancre}-titre`}>Tableau récapitulatif</h2>
          <div
            className="cmp-tab"
            role="region"
            tabIndex={0}
            aria-labelledby={`${ancre}-titre`}
            dangerouslySetInnerHTML={{ __html: tableau }}
          />
        </section>
      ),
    });
  }

  // L'encart du milieu suit la section « Quand choisir », jamais le tableau.
  let pointEncart: number | undefined;
  if (sections !== "") {
    const choisir = trouverH2(sections, /^quand\s+choisir/i);
    if (choisir) {
      const suite = sections.slice(choisir.fin).search(/<h2\b/i);
      const coupe = suite < 0 ? sections.length : choisir.fin + suite;
      blocs.push({ type: "html", html: sections.slice(0, coupe) });
      if (coupe < sections.length) blocs.push({ type: "html", html: sections.slice(coupe) });
      pointEncart = blocs.length - (coupe < sections.length ? 1 : 0);
    } else {
      blocs.push({ type: "html", html: sections });
    }
  }

  const liste =
    duel && extrait
      ? listeVisible({
          pageUrl,
          ancre: "comparatif",
          nom: titre,
          elements: [{ nom: duel.a }, { nom: duel.b }],
        })
      : null;

  return {
    blocs,
    jsonLdEnPlus: liste ? [liste] : [],
    feuille: FEUILLE_COMPARATIF_2027,
    systemeInterdit: true,
    ...(pointEncart === undefined ? {} : { pointEncart }),
  };
};
