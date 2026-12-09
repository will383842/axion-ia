import type { FicheTextes } from "../types";
import { APPEL_DIAGNOSTIC } from "./commun";

/**
 * S09 : les textes de `TEXTES-CLIENTS-CLARTE.md` (titre bénéfice d'abord, un exemple concret). Aucun montant :
 * « Sur devis ». Les trois blocs, puis « Comment ça se passe » en quatrième tuile ; la preuve en pied de bloc.
 */
export function ficheSitesWeb(): FicheTextes {
  return {
    cle: "sites-web",
    titreDocument: "Sites web augmentés par l’IA · Axion-IA.com",
    carteStyle: "tuiles",
    hero: {
      surtitre: "Sites web augmentés par l’IA, Axion-IA.com",
      avant: "Votre site répond à vos clients, ",
      accent: "jour et nuit",
      apres: "",
      chapo:
        "Nous ajoutons à votre site actuel un assistant qui connaît vos pages et vos documents. Sans refaire le site. Exemple : un client demande le soir si un produit existe dans sa taille, l’assistant lui répond.",
      pastilles: [
        "Sites vitrines et boutiques en ligne",
        "Shopify, WooCommerce, PrestaShop, WordPress, Magento ou autre",
      ],
      arche: "IA",
    },
    cartes: [
      {
        numero: "1",
        titre: "Il répond aux questions qui reviennent toujours",
        texte: "À partir de vos pages et de vos documents.",
      },
      {
        numero: "2",
        titre: "Vos visiteurs trouvent ce qu’ils cherchent",
        texte: "En écrivant comme ils parlent.",
      },
      {
        numero: "3",
        titre: "Chaque visiteur voit ce qui lui correspond",
        texte: "Produits proposés et messages adaptés à ce qu’il cherche.",
      },
      {
        numero: "4",
        etiquette: "Comment ça se passe",
        titre: "Trois étapes",
        texte:
          "1. Nous étudions votre site. 2. Devis détaillé. 3. Nous installons l’assistant sur votre site.",
      },
    ],
    avant: [],
    apres: [],
    appel: APPEL_DIAGNOSTIC,
    bonus:
      "Hébergement en Union européenne, conforme RGPD. Vos contenus ne servent pas à entraîner de modèle tiers. Le code et la base de connaissance vous appartiennent.",
    mise: { gauche: "Sur devis", droite: "Sans refaire votre site" },
  };
}
