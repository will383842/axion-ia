import type { FicheTextes } from "../types";

/**
 * S09 : les textes de la maquette validée par Will (`S09-sites-web`), mot pour mot. Aucun montant : « Sur devis ».
 * Ce que `FicheTextes` n'exprime pas (titres de blocs, plateformes, déroulé, preuves) est dans `MAQUETTE_SITES_WEB`,
 * lu par la page sur mesure `rendu/s09-sites-web.tsx`.
 */
export const MAQUETTE_SITES_WEB = {
  titreTuiles: { avant: "Ce que votre site ", accent: "sait faire" },
  titrePlateformes: { avant: "Votre site actuel, ", accent: "conservé" },
  plateformes: ["Shopify", "WooCommerce", "PrestaShop", "WordPress", "Magento", "Autre site"],
  etapes: ["Nous étudions votre site", "Devis détaillé", "Mise en place sur votre site"],
  preuves: ["Hébergement en Europe", "Conforme au RGPD", "Un seul interlocuteur"],
} as const;

export function ficheSitesWeb(): FicheTextes {
  return {
    cle: "sites-web",
    titreDocument: "Votre site répond à vos clients, jour et nuit · Axion-IA.com",
    carteStyle: "tuiles",
    hero: {
      surtitre: "Sur devis · partout en France",
      avant: "Votre site répond à vos clients, ",
      accent: "jour et nuit",
      apres: "",
      chapo: "Un assistant IA nourri de vos contenus, ajouté à votre site actuel. Sans refonte.",
      pastilles: [],
      arche: "",
    },
    cartes: [
      {
        numero: "1",
        titre: "Chatbot sur vos contenus",
        texte:
          "Il répond aux questions qui reviennent toujours, à partir de vos pages et de vos documents.",
      },
      {
        numero: "2",
        titre: "Recherche qui comprend",
        texte:
          "Vos visiteurs écrivent comme ils parlent et trouvent le bon produit ou la bonne page.",
      },
      {
        numero: "3",
        titre: "Suggestions intelligentes",
        texte: "Le site propose à chaque visiteur ce qui lui correspond le mieux.",
      },
      {
        numero: "4",
        titre: "Parcours personnalisé",
        texte:
          "Les messages et les contenus s’adaptent au visiteur, selon ce qu’il vient chercher.",
      },
    ],
    avant: [],
    apres: [],
  };
}
