import type { FicheV2Fixture } from "./camille-v2";

/**
 * Fiche de mesure GAB-00 : « Thomas, Nantes », toutes les réponses facultatives remplies
 * (`region_aime`, `zone`, 3 `terrain_*`, `langues`, `reseaux`), 3 secteurs, 4 étapes.
 * Données fictives.
 */
export const THOMAS_V2: FicheV2Fixture = {
  prenom: "Thomas",
  ville: "Nantes",
  departementCode: "44",
  jobTitle:
    "Ancien responsable logistique, je présente Axion-IA.com aux dirigeants de Loire-Atlantique.",
  bioMd:
    "J'ai travaillé vingt ans dans la logistique, des quais de chargement jusqu'à la direction d'un entrepôt régional. J'y ai vu des équipes recopier les mêmes informations d'un tableau à l'autre, soir après soir. Depuis 2026, je présente Axion-IA.com, une entreprise française, aux dirigeants que je connais autour de Nantes. J'aime les rencontres simples, sur le terrain, et partir de ce qui coince vraiment dans la journée.",
  languages: ["anglais", "espagnol"],
  questionnaireVersion: "v2",
  categoryAnswers: {
    commun: { presenteeComme: "collaborateur" },
    categorie: {
      etape_1_periode: "2012 – 2024",
      etape_1_texte: "Directeur d'un entrepôt régional de transport, à Carquefou",
      etape_2_periode: "2008 – 2012",
      etape_2_texte: "Chef d'équipe sur une plateforme de distribution, à Saint-Herblain",
      etape_3_periode: "2005 – 2008",
      etape_3_texte: "Cariste puis préparateur de commandes, à Nantes",
      etape_4_periode: "2004 – 2005",
      etape_4_texte: "Emploi saisonnier dans un port de pêche, à La Turballe",
      secteur_1_nom: "Transport et logistique",
      secteur_1_phrase:
        "Je connais les journées rythmées par les départs de camions, où chaque retard se répercute sur toute la chaîne.",
      secteur_2_nom: "Commerce de gros",
      secteur_2_phrase:
        "J'ai vu de près les commandes, les stocks et la facturation recopiés à la main.",
      secteur_3_nom: "Entreprises familiales de l'industrie",
      secteur_3_phrase:
        "Je sais combien le dirigeant porte seul la plupart des décisions du quotidien.",
      chemin_ia:
        "En 2024, un transporteur que je connais depuis longtemps m'a montré comment il préparait ses tournées avec un assistant. Le gain de temps m'a frappé, et j'ai voulu comprendre comment en faire profiter d'autres dirigeants.",
      pourquoi_axion:
        "Parce que l'équipe explique l'IA avec des mots simples et part toujours des dossiers de l'entreprise. Je sais à qui je présente les dirigeants que je connais.",
      region_aime:
        "L'estuaire de la Loire le dimanche matin, et ce goût du travail bien fait que l'on retrouve chez les petits industriels du pays nantais.",
      zone: "Nantes, Saint-Nazaire et le vignoble nantais",
      terrain_phrase: "L'IA, c'est pour les grandes entreprises, pas pour nous.",
      terrain_temps_perdu:
        "Recopier les mêmes informations d'un devis à une facture, puis dans un tableau.",
      terrain_comprendre: "Qu'on peut commencer petit, sur une tâche qui agace tout le monde.",
      reseaux: "Club des entrepreneurs de l'Ouest nantais",
    },
  },
  arrivee: {
    moisAnnee: "décembre 2026",
    moisAnneeCourt: "déc. 2026",
    aaaaMm: "2026-12",
    annee: 2026,
  },
};
