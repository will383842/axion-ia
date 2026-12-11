import { DUREE_RDV, DUREE_RDV_COURTE } from "@/content/offre";

import type { FicheTextes } from "../types";

/**
 * S10 : la petite fiche A5 remise après un échange (pack de départ ×50), textes de la maquette validée par Will
 * (`S10-prochaine-etape`), mot pour mot. Aucun montant. Le bloc « Ce dont nous avons parlé » est à remplir à la
 * main (3 lignes) ; la phrase du QR (`phraseQr`) reste celle du modèle.
 */
export function ficheProchaineEtape(): FicheTextes {
  return {
    cle: "prochaine-etape",
    format: "A5",
    titreDocument: "Merci pour notre échange · Axion-IA.com",
    carteStyle: "etapes",
    phraseQr:
      "Scannez le code : vous arrivez sur ma page web, d’où vous réservez votre Diagnostic IA.",
    hero: {
      avant: "Merci pour notre ",
      accent: "échange",
      apres: "",
      chapo: "La suite, si vous le souhaitez : un Diagnostic IA gratuit.",
      pastilles: [],
      arche: "",
    },
    cartes: [],
    avant: [],
    apres: [{ type: "lignes", titre: "Ce dont nous avons ", accent: "parlé", nombre: 3 }],
    appel: {
      type: "mise-en-avant",
      grand: "45",
      sous: "gratuit",
      titre: "Diagnostic IA gratuit",
      accent: "",
      texte: "45 minutes, en visio ou au téléphone. Sans engagement.",
    },
  };
}
