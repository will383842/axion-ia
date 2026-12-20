// fichier généré, ne pas modifier à la main (scripts/realisations-concretes/generer-donnees.ts)
/* eslint-disable */
import type { RealisationConcrete } from "./types";

export const REALISATIONS: ReadonlyArray<RealisationConcrete> = [
  {
    id: "OC-01",
    titre: "Les devis du chantier partent le jour même",
    lot: "lot-7",
    section: "Section bâtiment",
    vecu: "Après la visite d'un chantier, le dirigeant rédige ses devis le soir, parfois trois jours plus tard.",
    miseEnPlace:
      "Un outil prépare un premier devis à partir des notes de visite, le dirigeant relit et ajuste.",
    changement: "Le client reçoit sa proposition pendant qu'il y pense encore.",
    resultats: ["Chiffre d'affaires", "Productivité"],
    validation: "Le dirigeant relit chaque devis avant l'envoi.",
    pourQui: "Entreprises du bâtiment de 5 à 20 personnes, second œuvre.",
    ligneDevis: "Mise en place d'un assistant de devis, une demi-journée.",
  },
  {
    id: "OC-02",
    titre: "Les avis clients reçoivent une réponse sous 24 h",
    lot: "lot-7",
    section: "Section restauration",
    vecu: "Les avis s'accumulent sans réponse, faute de temps entre deux services.",
    miseEnPlace: "Des brouillons de réponses sont proposés pour chaque nouvel avis.",
    changement: "Chaque client voit que son retour compte.",
    resultats: ["Chiffre d'affaires", "Marge"],
    validation: "Le responsable valide chaque réponse.",
    pourQui: "Restaurant, hôtel, café indépendant.",
    ligneDevis: "Brouillons d'avis, une journée de paramétrage.",
  },
  {
    id: "OC-03",
    titre: "Les pièces des clients arrivent déjà classées",
    lot: "lot-7",
    section: "Section comptabilité",
    vecu: "Chaque fin de mois, l'équipe trie des pièces reçues dans le désordre.",
    miseEnPlace: "Un tri automatique propose un classement, l'équipe corrige les exceptions.",
    changement: "Le temps de saisie est employé à conseiller les clients.",
    resultats: ["Charges", "Productivité"],
    validation: "Un collaborateur vérifie le classement.",
    pourQui: "Cabinet comptable, PME.",
    ligneDevis: "Tri des pièces, deux jours.",
  },
];
