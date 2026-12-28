import type { FicheTextes } from "../types";
import type { PageFicheDonnees } from "./formation";

/**
 * S06 : « L'audit IA de votre entreprise », mot pour mot comme la maquette validée par Will. L'audit est sur
 * devis : aucun montant sur cette fiche.
 */
export function ficheAudit(): FicheTextes {
  return {
    cle: "audit",
    titreDocument: "L’audit IA de votre entreprise · Axion-IA.com",
    carteStyle: "etapes",
    contactCompact: true,
    hero: {
      avant: "L’audit ",
      accent: "IA",
      apres: " de votre entreprise",
      chapo: "Voir où l’IA fait gagner du temps, avant d’investir.",
      pastilles: [],
      arche: "",
    },
    cartes: [
      {
        numero: "1",
        titre: "Audit ciblé",
        texte: "Un service passé en revue : ses tâches, ses priorités, un plan chiffré.",
      },
      {
        numero: "2",
        titre: "Audit stratégique",
        texte: "Plusieurs services : une vision d’ensemble et des priorités.",
      },
    ],
    avant: [],
    apres: [],
  };
}

/** Les trois chiffres de la bande du bas : `grand` en 27 pt (ou 20 pt), `petit` à côté, puis le libellé. */
export interface DonneesAudit extends PageFicheDonnees {
  bande: { grand: string; petit?: string; libelle: string }[];
}

export const DONNEES_AUDIT: DonneesAudit = {
  cachet: { grand: "2", petit: "niveaux" },
  titreLignes: [
    [{ texte: "L’audit " }, { texte: "IA", accent: true }, { texte: " de votre" }],
    [{ texte: "entreprise" }],
  ],
  titreCartes: { avant: "Un audit, ", accent: "deux", apres: " niveaux" },
  encadres: [
    {
      titre: { avant: "Les ", accent: "trois", apres: " ciblés" },
      pastilles: ["Solo : à distance", "Standard : site + visio", "Avancé : multi-acteurs"],
    },
    {
      titre: { avant: "Ce que vous ", accent: "recevez" },
      pastilles: ["Rapport complet", "Plan d’action chiffré", "Restitution orale"],
    },
  ],
  etapesTitre: { avant: "Comment ", accent: "ça se passe" },
  etapes: [
    "Vous décrivez votre contexte lors d’un échange gratuit avec une personne de l’équipe.",
    "Nous calibrons le niveau adapté à votre périmètre.",
    "Nous menons l’audit, puis nous vous restituons le rapport.",
  ],
  bande: [
    { grand: "Gratuit", libelle: "L’échange avec l’équipe, sans engagement" },
    { grand: "Rapport", libelle: "Plan d’action chiffré et restitution orale" },
    { grand: "Sur devis", libelle: "Aucun montant affiché" },
  ],
};
