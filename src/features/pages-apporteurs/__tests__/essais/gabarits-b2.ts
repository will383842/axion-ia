/**
 * Contenus d'essai des gabarits Profil, Métier et Situation. Jamais dans `contenus/` : ce ne sont pas des pages.
 * Les montants passent par les jetons ; les exemples d'entreprise commencent par une PME (plan 13, F.10 et F.11).
 */
const src = [{ type: "plan12A", ref: "A.3" }];

const exemples = {
  id: "entreprises",
  intertitre: "Quelles entreprises connaissez-vous ?",
  chapo:
    "Pensez aux dirigeants que vous rencontrez déjà : ceux dont l'équipe a grandi, ceux qui ouvrent un second site, ceux qui recrutent pour suivre les demandes, ou qui cherchent du temps.",
  fond: "ivoire",
  bloc: {
    type: "exemples",
    sources: src,
    exemples: [
      {
        titre: "Un industriel avec bureau d'études",
        texte: "Plusieurs services, des devis longs à préparer et un planning refait souvent.",
        taille: "pme",
      },
      {
        titre: "Une association employeuse",
        texte: "Des équipes, des adhérents et des dossiers de financement à suivre toute l'année.",
        taille: "association-collectivite",
      },
    ],
  },
};

const formule = {
  id: "commission",
  intertitre: "Que touchez-vous si l'entreprise achète ?",
  accent: "achète",
  fond: "peche",
  bloc: { type: "formule", forme: "courte", sources: src },
};

const commun = {
  misAJour: "2026-12-26",
  appel: {
    intertitre: "Et si nous en parlions ensemble ?",
    texte: "Prenez un rendez-vous et posez vos questions.",
  },
};

export const essaiProfil = () => ({
  ...commun,
  slug: "prestataire-informatique-apporteur-d-affaires",
  titre: "Prestataire informatique : vos clients parlent d'IA ?",
  description:
    "Vous suivez les outils de vos clients. Voyez comment leur recommander La Journée IA comme apporteur d'affaires.",
  h1: "Prestataire informatique, vos clients parlent d'IA ?",
  h1Accent: "clients",
  reponse:
    "Vous pouvez leur recommander La Journée IA sans la vendre. Vous indiquez l'entreprise, puis notre équipe prend le relais.",
  fil: "Prestataire informatique",
  illustration: {
    nom: "carnet",
    mots: ["Industrie", "Négoce", "Clinique", "Transport"],
    taille: "pme",
  },
  sections: [
    {
      id: "acquis",
      intertitre: "Qu'avez-vous déjà en main ?",
      fond: "sable",
      bloc: {
        type: "coches",
        sources: src,
        points: [
          "La confiance des dirigeants que vous dépannez",
          "La vue sur leurs outils et leurs tâches répétées",
          "Des visites régulières qui vous font entendre ce qui ralentit chaque service",
          "Un vocabulaire que les équipes comprennent sans explication technique",
        ],
      },
    },
    {
      id: "gestes",
      intertitre: "Que faites-vous en quatre gestes ?",
      fond: "ivoire",
      bloc: {
        type: "frise",
        sources: src,
        etapes: [
          { titre: "Vous repérez", texte: "Un dirigeant vous parle d'une tâche qui pèse." },
          { titre: "Vous demandez", texte: "Vous demandez son accord pour le présenter." },
          { titre: "Vous déclarez", texte: "Vous notez l'entreprise dans votre espace." },
          {
            titre: "Vous suivez",
            texte:
              "Vous voyez où en est la demande, sans relancer personne ni rédiger de compte rendu.",
          },
        ],
      },
    },
    exemples,
    {
      id: "offre",
      intertitre: "Que recommandez-vous exactement ?",
      fond: "sable",
      bloc: {
        type: "offre",
        sources: src,
        paragraphes: ["La Journée IA : une journée dans les locaux de l'entreprise."],
      },
    },
    formule,
  ],
});

export const essaiMetier = (casLies: ReadonlyArray<string> = []) => ({
  ...commun,
  slug: "recommander-la-journee-ia-industriel",
  titre: "Comment recommander La Journée IA à un industriel ?",
  description:
    "Vous connaissez des industriels. Voyez comment leur recommander La Journée IA, avec des exemples publiés.",
  h1: "Comment recommander La Journée IA à un industriel ?",
  h1Accent: "industriel",
  reponse:
    "Vous posez une question sur son atelier et vous demandez à le présenter. Le contenu et le prix restent notre affaire.",
  fil: "Industriel",
  illustration: { nom: "atelier", mots: ["Devis", "Planning", "Dossier qualité"], taille: "pme" },
  faitMetier: {
    texte: "Un dossier de fabrication rassemble des pièces venues de plusieurs services.",
    sources: src,
  },
  casLies: [...casLies],
  sections: [
    {
      id: "cas",
      intertitre: "Où lire des exemples du métier ?",
      fond: "ivoire",
      bloc: {
        type: "cas-concrets",
        sources: src,
        intro: "Des exemples types publiés sur le site.",
      },
    },
    {
      id: "mots",
      intertitre: "Quels mots parlent à ce dirigeant ?",
      fond: "peche",
      bloc: {
        type: "bulles",
        sources: src,
        bulles: [
          { question: "Qui prépare vos devis quand un plan arrive ?", origine: "piste" },
          { question: "Qui rassemble le dossier avant une livraison ?", origine: "piste" },
        ],
      },
    },
    exemples,
    {
      id: "offre",
      intertitre: "Qui explique La Journée IA ?",
      fond: "sable",
      bloc: {
        type: "offre",
        sources: src,
        paragraphes: ["La page de l'offre dit le contenu et le prix, à jour."],
      },
    },
  ],
});

export const essaiSituation = () => ({
  ...commun,
  slug: "situation-type-commercial",
  titre: "Situation type : un commercial présente un client",
  description:
    "Un exemple type, ce n'est pas un témoignage : un commercial présente un dirigeant et suit la demande.",
  h1: "Comment un commercial présente-t-il un client ?",
  h1Accent: "client",
  reponse:
    "Il demande l'accord du dirigeant puis déclare l'entreprise. Notre équipe mène ensuite les échanges.",
  chapo: "Ceci est un exemple type, ce n'est pas un témoignage.",
  fil: "Situation : commercial",
  illustration: {
    nom: "situation",
    mots: ["Le commercial", "Le dirigeant", "Axion-IA.com"],
    taille: "pme",
  },
  sections: [
    {
      id: "deroule",
      intertitre: "Que se passe-t-il, scène après scène ?",
      chapo:
        "Trois moments d'une présentation ordinaire, dans une entreprise de fabrication qui compte plusieurs services et un bureau d'études.",
      fond: "ivoire",
      bloc: {
        type: "situations",
        sources: src,
        scenes: [
          {
            titre: "Au siège de l'industriel",
            texte:
              "Le commercial passe au siège pour son activité habituelle et entend le dirigeant parler de ses devis qui prennent du retard chaque semaine.",
            origine: "piste",
          },
          {
            titre: "La demande d'accord",
            texte:
              "Il demande au dirigeant s'il peut le présenter, puis attend une réponse claire avant d'aller plus loin dans la démarche, sans insister ni promettre quoi que ce soit au dirigeant.",
            origine: "page-du-site",
          },
          {
            titre: "La déclaration",
            texte:
              "Il note le nom de la société et celui de la personne rencontrée, puis il retourne à ses propres rendez-vous pendant que la demande avance.",
            origine: "page-du-site",
          },
        ],
      },
    },
    exemples,
    formule,
  ],
});
