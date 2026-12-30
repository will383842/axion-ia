import { createElement } from "react";
import { ancreLibre, extrairePremierTableau, marquerOptions } from "@/lib/blog/selection";
import { habillerTableaux, marquerCellules } from "@/lib/blog/comparatif";
import { listeVisible, optionsAffichees } from "@/lib/seo/gabarits-articles-jsonld";
import { abaisserH1 } from "@/server/content-gen/blog/transformations";
import type { BlocCorps2027, PreparerGabarit2027 } from "./types";

export const FEUILLE_SELECTION_2027 = "blog-gabarit-selection";

/** Titre d'origine du tableau, puis sa phrase d'introduction. */
const RE_ENTETE = /^<h2\b[^>]*>([\s\S]*?)<\/h2>([\s\S]*)$/i;

/**
 * Gabarit « Sélection » : le texte du générateur n'est jamais réécrit, seulement découpé et
 * habillé (options « n sur N » en compteur CSS, tableau de synthèse déplacé après les options).
 * Aucune phrase ajoutée : l'encadré de méthode n'existe que si le corps le porte déjà.
 * Un tableau sans titre de tableau reste à sa place, sous le texte qui l'annonce.
 * Le titre d'origine du tableau et sa phrase d'introduction partent avec lui : rien n'est perdu.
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
  const trouve = extrairePremierTableau(options.html);
  const synthese = trouve?.enteteRetire ? trouve : null;
  const reste = abaisserH1(synthese ? synthese.reste : habillerTableaux(options.html, "g-tab"));

  const blocs: BlocCorps2027[] = [{ type: "html", html: reste }];
  // Sans tableau déplacé : après TOUTES les options, jamais entre deux options.
  let pointEncart: number | undefined = blocs.length;
  if (synthese) {
    const entete = RE_ENTETE.exec(synthese.enteteRetire ?? "");
    const ancre = synthese.titreRetire ?? ancreLibre("tableau-de-synthese", html, []);
    const intro = entete?.[2]?.trim() ?? "";
    pointEncart = blocs.length;
    blocs.push({
      type: "noeud",
      cle: "synthese",
      noeud: createElement(
        "section",
        { className: "g-synthese", "aria-labelledby": ancre },
        createElement("h2", {
          id: ancre,
          dangerouslySetInnerHTML: { __html: entete?.[1] ?? "" },
        }),
        intro
          ? createElement("div", {
              className: "a-txt a-flux",
              dangerouslySetInnerHTML: { __html: intro },
            })
          : null,
        createElement("div", {
          className: "g-tab",
          role: "region",
          tabIndex: 0,
          "aria-labelledby": ancre,
          dangerouslySetInnerHTML: { __html: marquerCellules(synthese.tableau) },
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
    pointEncart,
    systemeInterdit: true,
    sansPastille: options.total === 0,
  };
};
