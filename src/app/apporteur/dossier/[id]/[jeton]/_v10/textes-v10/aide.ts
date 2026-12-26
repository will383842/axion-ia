/** Textes de « Aide » V10 (E-06). Tous les textes visibles de l'écran vivent ici. */
export const TEXTES_AIDE_V10 = {
  titre: "Une question ?",
  intro: "Nous vous répondons par e-mail.",
  poser: { titre: "Poser une question", phrase: "Un doute sur un document, une règle, un outil." },
  tutoriels: { titre: "Tous les tutoriels", phrase: "Les guides remis avec votre contrat." },
  faq: { titre: "Questions fréquentes" },
  retour: "Retour à mon espace",
  questions: [
    {
      q: "Comment déclarer une entreprise ?",
      r: "Depuis « Mes entreprises », choisissez « Déclarer une entreprise ». Préparez le numéro SIRET de l'entreprise, le nom et l'e-mail de la personne rencontrée. Nous prenons contact avec l'entreprise de votre part.",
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
      r: "Ouvrez la page « Retrouver mon espace » : nous vous renvoyons un nouveau lien par e-mail.",
      lien: { href: "/apporteur/dossier/retrouver", texte: "Retrouver mon espace" },
    },
    {
      q: "Comment modifier ma photo ou ma page publique ?",
      r: "Votre photo : dans « Mes documents », carte « Ma photo ». Votre page : dans « Ma page web ».",
    },
  ],
} as const;
