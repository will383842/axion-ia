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
        titre: "Audit sur place · 1 journée",
        texte: "Toute l’entreprise passée en revue, dans vos locaux, en une journée.",
      },
      {
        numero: "2",
        titre: "Audit ciblé",
        texte: "Un service ou un sujet précis. Trois formats : Solo, Standard ou Avancé.",
      },
      {
        numero: "3",
        titre: "Stratégique PME",
        texte: "Pour les PME de 20 à 250 salariés : une vision d’ensemble et des priorités.",
      },
      {
        numero: "4",
        titre: "Stratégique ETI",
        texte: "Pour une ou deux unités et un ou deux sites, avec un cadre de pilotage.",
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
  cachet: { grand: "1 jour", petit: "sur place" },
  titreLignes: [
    [{ texte: "L’audit " }, { texte: "IA", accent: true }, { texte: " de votre" }],
    [{ texte: "entreprise" }],
  ],
  titreCartes: { avant: "Un audit, ", accent: "quatre", apres: " formules" },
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
    "Vous décrivez votre contexte lors du Diagnostic IA gratuit de 45 minutes.",
    "Nous calibrons la formule adaptée à votre taille.",
    "Nous menons l’audit, puis nous vous restituons le rapport.",
  ],
  bande: [
    { grand: "45", petit: " min", libelle: "Diagnostic IA gratuit, sans engagement" },
    { grand: "1 ", petit: "contact", libelle: "Le même, du premier échange à la restitution" },
    { grand: "Sur devis", libelle: "Aucun montant affiché" },
  ],
};
