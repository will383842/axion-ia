import { DUREE_RDV, DUREE_RDV_COURTE } from "@/content/offre";

import type { FicheTextes } from "../types";

/**
 * S10 : la petite fiche A5 remise après un échange (pack de départ ×50). Textes de `TEXTES-CLIENTS-CLARTE.md`
 * § S10. Aucun montant. Le bloc « Ce dont nous avons parlé » est à remplir à la main (3 lignes).
 */
export function ficheProchaineEtape(): FicheTextes {
  return {
    cle: "prochaine-etape",
    format: "A5",
    titreDocument: "Prochaine étape · Axion-IA.com",
    carteStyle: "etapes",
    phraseQr:
      "Scannez le code : vous arrivez sur ma page web, d’où vous réservez votre Diagnostic IA.",
    hero: {
      avant: "Merci pour notre ",
      accent: "échange",
      apres: "",
      chapo: "La suite, si vous le souhaitez : le Diagnostic IA, gratuit.",
      pastilles: [],
      arche: "",
    },
    cartes: [],
    avant: [],
    apres: [
      { type: "lignes", titre: "Ce dont nous avons ", accent: "parlé", nombre: 3 },
      {
        type: "note",
        titre: "Pendant le Diagnostic, ",
        texte: "un expert d’Axion-IA.com regarde votre situation avec vous.",
      },
      {
        type: "note",
        titre: "Ensuite, vous décidez. ",
        texte: "Pour aller plus loin, Axion-IA.com vous envoie un devis.",
      },
    ],
    appel: {
      type: "mise-en-avant",
      grand: DUREE_RDV_COURTE,
      sous: "gratuit",
      titre: "Le ",
      accent: "Diagnostic IA, gratuit",
      texte: `${DUREE_RDV}, en visio ou par téléphone, sans engagement.`,
    },
  };
}
