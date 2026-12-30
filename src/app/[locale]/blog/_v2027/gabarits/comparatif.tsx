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
  while (prise(ancre)) {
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

/** Titre qui annonce une comparaison, même sans « A ou B ». */
const RE_COMPARAISON = /compar|versus|\bvs\b|diff[ée]rence|\bface à\b/i;
const RE_DERNIER_H2 = /<h2\b([^>]*)>((?:(?!<\/h2>)[\s\S])*)<\/h2>\s*$/i;

/**
 * Le tableau remonté laisse parfois derrière lui son titre, seul (« Le tableau » sans rien dessous).
 * Ce titre part alors avec le tableau : ni section vide, ni second titre inventé.
 */
function titreOrphelin(
  corps: string,
  reste: string,
): { reste: string; id: string | null; titre: string } | null {
  let commun = 0;
  while (commun < reste.length && corps[commun] === reste[commun]) commun += 1;
  // Dernier titre refermé avant le tableau.
  const fin = reste.lastIndexOf("</h2>", commun - 5);
  const debut = reste.lastIndexOf("<h2", fin);
  if (commun < 5 || fin < 0 || debut < 0) return null;
  const apres = reste.slice(fin + 5);
  if (apres.trim() !== "" && !/^\s*<h2\b/i.test(apres)) return null;
  const m = RE_DERNIER_H2.exec(reste.slice(debut, fin + 5));
  if (!m) return null;
  const id = /\bid\s*=\s*["']([^"']+)["']/i.exec(m[1] ?? "")?.[1] ?? null;
  return { reste: reste.slice(0, debut) + apres, id, titre: m[2] ?? "" };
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

/** Tableaux laissés à leur place : même cadre défilant que le tableau remonté, texte inchangé. */
function habillerTableaux(html: string): string {
  return html.replace(
    /(?:<div class="table-scroll">\s*)?(<table\b(?:(?!<table\b)[\s\S])*?<\/table>)(\s*<\/div>)?/gi,
    (tout, tableau: string, ferme: string | undefined) => {
      const enveloppe = /^<div/i.test(tout);
      if (enveloppe && !ferme) return tout;
      const cadre = `<div class="cmp-tab" role="region" tabindex="0" aria-label="Tableau">${marquerCellules(tableau)}</div>`;
      return enveloppe ? cadre : cadre + (ferme ?? "");
    },
  );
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
  const compare = duel !== null || RE_COMPARAISON.test(titre);
  // Gabarit deviné d'après un simple tableau : l'article ne compare rien. Le tableau reste alors à sa
  // place, avec le texte qui l'annonce, et la phrase de neutralité (fausse ici) n'est pas affichée.
  const extrait = compare ? remonterPremierTableau(corps) : null;
  const orphelin = extrait ? titreOrphelin(corps, extrait.reste) : null;
  const reste = orphelin?.reste ?? extrait?.reste ?? habillerTableaux(corps);

  // Introduction (avant le premier H2) puis sections.
  const premierH2 = reste.search(/<h2\b/i);
  const intro = marquerEnBref(premierH2 < 0 ? reste : reste.slice(0, premierH2));
  const sections = premierH2 < 0 ? "" : reste.slice(premierH2);

  const blocs: BlocCorps2027[] = [];
  if (intro.trim() !== "") blocs.push({ type: "html", html: intro });

  if (compare) {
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
    const ancre = orphelin?.id ?? ancreLibre(corps);
    const tableau = marquerCellules(avecLegende(extrait.tableau, titre));
    blocs.push({
      type: "noeud",
      cle: "tableau",
      noeud: (
        <section className="cmp-synthese" aria-labelledby={ancre}>
          <h2
            id={ancre}
            dangerouslySetInnerHTML={{ __html: orphelin?.titre ?? "Tableau récapitulatif" }}
          />
          <div
            className="cmp-tab"
            role="region"
            tabIndex={0}
            aria-labelledby={ancre}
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
