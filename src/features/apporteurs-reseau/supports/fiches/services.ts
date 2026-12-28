import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

import type { FicheTextes } from "../types";

const SUR_DEVIS = "Sur devis";

/**
 * S02 : les textes de la maquette validée (`S02-services.html`), mot pour mot. La page est dessinée par
 * `rendu/s02-services.tsx`. Seule la Journée IA porte un montant : `formatTierPrice(JOURNEE_IA_TIER)`.
 */
export function ficheServices(): FicheTextes {
  return {
    cle: "services",
    titreDocument: "Tous nos services en une page · Axion-IA.com",
    carteStyle: "tuiles",
    contactCompact: true,
    hero: {
      avant: "Tous nos services, ",
      accent: "en une page",
      apres: "",
      chapo:
        "Axion-IA.com audite, forme et met l’IA en place dans votre entreprise, partout en France.",
      pastilles: ["Une équipe avec vous", "Toute la France", "Sans engagement"],
      arche: "IA",
    },
    avant: [
      {
        type: "vedette",
        titre: "La Journée IA ",
        accent: "chez vous",
        texte: "Audit le matin, formation de vos équipes l’après-midi, dans vos locaux.",
        prix: formatTierPrice(JOURNEE_IA_TIER),
        prixSous: "par journée",
      },
    ],
    cartes: [
      {
        numero: "1",
        titre: "Audit",
        texte: "Où l’IA vous fait gagner du temps.",
        pastille: SUR_DEVIS,
      },
      {
        numero: "2",
        titre: "Formation",
        texte: "Vos équipes à l’aise avec l’IA.",
        pastille: SUR_DEVIS,
      },
      {
        numero: "3",
        titre: "Mise en place",
        texte: "Des outils qui travaillent pour vous.",
        pastille: SUR_DEVIS,
      },
      {
        numero: "4",
        titre: "Dirigeants",
        texte: "Accompagnement et conférences.",
        pastille: SUR_DEVIS,
      },
    ],
    apres: [],
    appel: {
      type: "mise-en-avant",
      grand: "Gratuit",
      sous: "visio ou téléphone",
      titre: "Un ",
      accent: "échange",
      fin: " gratuit",
      texte: "Avec une personne de l’équipe, pour regarder votre situation, sans engagement.",
    },
  };
}
