import type { FicheTextes } from "../types";

/** Un titre à mot d'accent : « Trois » + « niveaux » (italique) + « , un seul interlocuteur ». */
export interface TitreAccent {
  avant: string;
  accent: string;
  apres?: string;
}

/** Un segment de ligne du titre du hero : `accent` = Fraunces italique, ocre clair, souligné d'un trait ondulé. */
export interface SegmentTitre {
  texte: string;
  accent?: boolean;
}

/**
 * Ce que la maquette S05 / S06 montre et que `FicheTextes` n'exprime pas : cachet rond du hero, coupes du titre,
 * encadré de pastilles, frise « Comment ça se passe », bande de chiffres. Lu par `rendu/s05-formation.tsx` et
 * `rendu/s06-audit.tsx` ; aucun montant (tout est « sur devis »).
 */
export interface PageFicheDonnees {
  /** Cachet rond safran incliné du hero : le chiffre (gras) et sa précision. */
  cachet: { grand: string; petit: string };
  /** Le titre du hero, coupé comme la maquette (une ligne du tableau = une ligne imprimée). */
  titreLignes: SegmentTitre[][];
  /** Titre de la bande safran qui porte les cartes. */
  titreCartes: TitreAccent;
  /** Les deux encadrés de pastilles : le premier cerné de brique, le second miel. */
  encadres: [
    { titre: TitreAccent; pastilles: string[] },
    { titre: TitreAccent; pastilles: string[] },
  ];
  /** « Comment ça se passe » : trois étapes. */
  etapesTitre: TitreAccent;
  etapes: [string, string, string];
}

/** S05 : les durées et le « Sur devis » de la bande de chiffres (la maquette en fait une bande, puis une pastille). */
export interface DonneesFormation extends PageFicheDonnees {
  durees: { nombre: string; unite: string; libelle: string }[];
  devis: string;
}

/**
 * S05 : « Former vos équipes à l'IA », mot pour mot comme la maquette validée par Will. Aucun montant (sur
 * devis, par groupe) ; jamais de déduction Journée IA, de financement ni de certification sur cette fiche.
 */
export function ficheFormation(): FicheTextes {
  return {
    cle: "formation",
    titreDocument: "Former vos équipes à l’IA · Axion-IA.com",
    carteStyle: "etapes",
    hero: {
      avant: "Former vos équipes à ",
      accent: "l’IA",
      apres: "",
      chapo: "Sur site, avec vos propres dossiers. Partout en France.",
      pastilles: [],
      arche: "",
    },
    cartes: [
      {
        numero: "1",
        titre: "Générale",
        texte: "Une première prise en main pour toute l’équipe, même sans aucune expérience.",
      },
      {
        numero: "2",
        titre: "Par métier",
        texte: "Des exercices sur les tâches de chaque service, avec ses propres documents.",
      },
      {
        numero: "3",
        titre: "Par secteur",
        texte: "Des cas concrets de votre activité, avec ses règles et son vocabulaire.",
      },
    ],
    avant: [],
    apres: [],
  };
}

export const DONNEES_FORMATION: DonneesFormation = {
  cachet: { grand: "4 h", petit: "à 2 jours" },
  titreLignes: [[{ texte: "Former vos équipes à" }], [{ texte: "l’IA", accent: true }]],
  titreCartes: { avant: "Trois ", accent: "niveaux", apres: ", un seul interlocuteur" },
  durees: [
    { nombre: "4", unite: "h", libelle: "Demi-journée" },
    { nombre: "1", unite: "jour", libelle: "Journée complète" },
    { nombre: "2", unite: "jours", libelle: "Pour aller plus loin" },
  ],
  encadres: [
    {
      titre: { avant: "Les ", accent: "métiers" },
      pastilles: [
        "Commerciaux",
        "RH",
        "Marketing",
        "Finance",
        "Achats",
        "Juridique",
        "Relation client",
        "Informatique",
        "Production",
      ],
    },
    {
      titre: { avant: "Les ", accent: "secteurs" },
      pastilles: [
        "BTP",
        "Commerce",
        "Industrie",
        "Santé",
        "Immobilier",
        "Hôtellerie-restauration",
        "Banque-assurance",
        "Transport-logistique",
      ],
    },
  ],
  etapesTitre: { avant: "Comment ", accent: "ça se passe" },
  etapes: [
    "Nous choisissons l’outil et le niveau avec vous.",
    "Nous formons vos équipes sur site, sur leurs propres dossiers.",
    "Chacun repart avec son dossier de travail.",
  ],
  devis: "Sur devis",
};
