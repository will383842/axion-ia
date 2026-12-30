/** Textes de «\u00a0Aide\u00a0» V10 (E-06). Tous les textes visibles de l'écran vivent ici. */
export const TEXTES_AIDE_V10 = {
  titre: "Une question\u00a0?",
  intro: "Nous vous répondons par e-mail.",
  poser: { titre: "Poser une question", phrase: "Un doute sur un document, une règle, un outil." },
  tutoriels: { titre: "Tous les tutoriels", phrase: "Les guides remis avec votre contrat." },
  faq: { titre: "Questions fréquentes" },
  ecrire: "Poser une question",
  reservation: "Durée de réservation",
  retour: "Retour à mon espace",
  questions: [
    {
      q: "Comment déclarer une entreprise\u00a0?",
      r: "Depuis «\u00a0Mes entreprises\u00a0», choisissez «\u00a0Déclarer une entreprise\u00a0». Préparez le numéro SIRET de l'entreprise, le nom et l'e-mail de la personne rencontrée. Nous prenons contact avec l'entreprise de votre part.",
    },
    {
      q: "Où voir mes commissions\u00a0?",
      r: "Dans «\u00a0Mes commissions\u00a0» : chaque commission y est listée avec son état. Elle est due quand le client a payé l'intégralité de sa commande.",
    },
    {
      q: "Comment changer de compte bancaire\u00a0?",
      r: "Dans «\u00a0Mes documents\u00a0», carte «\u00a0Mon compte bancaire\u00a0» : demandez le changement, confirmez par l'e-mail que nous vous envoyons, puis nous vérifions votre RIB.",
    },
    {
      q: "J'ai perdu mon lien d'accès. Que faire\u00a0?",
      r: "Ouvrez la page «\u00a0Retrouver mon espace\u00a0» : nous vous renvoyons un nouveau lien par e-mail.",
      lien: { href: "/apporteur/dossier/retrouver", texte: "Retrouver mon espace" },
    },
    {
      q: "Comment modifier ma photo ou ma page publique\u00a0?",
      r: "Votre photo : dans «\u00a0Mes documents\u00a0», carte «\u00a0Ma photo\u00a0». Votre page : dans «\u00a0Ma page web\u00a0».",
    },
  ],
} as const;
