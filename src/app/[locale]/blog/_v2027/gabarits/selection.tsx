import { createElement } from "react";
import { ancreLibre, echapper, extrairePremierTableau, marquerOptions } from "@/lib/blog/selection";
import { listeVisible, optionsAffichees } from "@/lib/seo/gabarits-articles-jsonld";
import { abaisserH1 } from "@/server/content-gen/blog/transformations";
import type { BlocCorps2027, PreparerGabarit2027 } from "./types";

export const FEUILLE_SELECTION_2027 = "blog-gabarit-selection";

const TITRE_SYNTHESE = "Tableau de synthèse";
const METHODE = "Notre méthode, en une phrase :";
const NEUTRALITE =
  "cette sélection ne classe aucune offre d’Axion-IA.com et n’est financée par aucun éditeur.";
const RE_AXION = /axion[-\s\u00a0]?ia/i;

/**
 * Gabarit « Sélection » : le texte du générateur n'est jamais réécrit, seulement découpé et
 * habillé (phrase de neutralité, options « n sur N » en compteur CSS, tableau de synthèse
 * déplacé après les options). Aucune note, aucun classement chiffré, aucun prix.
 * L'encart du milieu s'insère AVANT le tableau (`pointEncart`), jamais dans la liste.
 */
export const preparerSelection2027: PreparerGabarit2027 = ({ html, titre, pageUrl }) => {
  // Les options se comptent AVANT d'abaisser un éventuel H1 : un titre de corps n'est pas une option.
  const corps = html;
  // Premier passage : compter les options ; second : poser « sur N » dans chaque titre.
  const { total } = marquerOptions(corps, { libelleSur: "sur", bandeau: "" });
  const options =
    total > 0
      ? marquerOptions(corps, { libelleSur: `sur ${total}`, bandeau: "" })
      : { html: corps, total: 0 };
  const synthese = extrairePremierTableau(options.html);
  const reste = abaisserH1(synthese ? synthese.reste : options.html);

  // La phrase promet « aucune offre d'Axion-IA.com classée » : absente si le corps en parle.
  const neutralite = RE_AXION.test(html)
    ? ""
    : `<p class="g-neutre" data-aeo="neutrality"><span><strong>${echapper(METHODE)}</strong> ${echapper(NEUTRALITE)}</span></p>`;

  const blocs: BlocCorps2027[] = [{ type: "html", html: neutralite + reste }];
  let pointEncart: number | undefined;
  if (synthese) {
    const ancre = ancreLibre("tableau-de-synthese", html, []);
    pointEncart = blocs.length;
    blocs.push({
      type: "noeud",
      cle: "synthese",
      noeud: createElement(
        "section",
        { id: ancre, className: "g-synthese", "aria-labelledby": `${ancre}-titre` },
        createElement("h2", { id: `${ancre}-titre` }, TITRE_SYNTHESE),
        createElement("div", {
          className: "g-tab",
          role: "region",
          tabIndex: 0,
          "aria-labelledby": `${ancre}-titre`,
          dangerouslySetInnerHTML: { __html: synthese.tableau },
        }),
      ),
    });
  }

  const liste = listeVisible({
    pageUrl,
    ancre: "classement",
    nom: titre,
    elements: optionsAffichees(options.html),
  });

  return {
    blocs,
    jsonLdEnPlus: liste ? [liste] : [],
    feuille: FEUILLE_SELECTION_2027,
    ...(pointEncart === undefined ? {} : { pointEncart }),
    systemeInterdit: true,
  };
};
