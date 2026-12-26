/** Textes de « Aide » V10 (E-06). Tous les textes visibles de l'écran vivent ici. */
export const TEXTES_AIDE_V10 = {
  titre: "Une question ?",
  intro: "Nous répondons ici et par e-mail.",
  poser: { titre: "Poser une question", phrase: "Un doute sur un document, une règle, un outil." },
  tutoriels: { titre: "Tous les tutoriels", phrase: "Les guides remis avec votre contrat." },
  faq: { titre: "Questions fréquentes" },
  retour: "Retour à mon espace",
  questions: [
    {
      q: "Comment déclarer une entreprise ?",
      r: "Depuis « Mes entreprises », choisissez « Déclarer une entreprise », puis renseignez son nom et la personne à contacter. Nous prenons contact avec l'entreprise de votre part.",
    },
    {
      q: "Où voir mes commissions ?",
      r: "Dans « Mes commissions » : chaque commission y est listée avec son état. Elle est due quand le client a payé l'intégralité de sa commande.",
    },
    {
      q: "Comment changer de compte bancaire ?",
      r: "Dans « Mes documents », carte « Mon compte bancaire » : demandez le changement, confirmez par l'e-mail que nous vous envoyons, puis nous vérifions votre RIB.",
    },
    {
      q: "J'ai perdu mon lien d'accès. Que faire ?",
      r: "Allez sur « Retrouver mon espace » (page /apporteur/dossier/retrouver) : nous vous renvoyons un nouveau lien par e-mail.",
    },
    {
      q: "Comment modifier ma photo ou ma page publique ?",
      r: "Dans « Ma page web » : la photo et les informations montrées sur votre page se changent au même endroit.",
    },
  ],
} as const;
