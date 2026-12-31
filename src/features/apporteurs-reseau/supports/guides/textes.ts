/**
 * Textes des guides « Pour moi » (PUR : aucune base, aucun rendu). Aucune promesse, aucun prix, aucun objectif,
 * « Axion-IA.com » en entier. Les textes pour les médias sont à relire par Williams avant l'allumage.
 */
import { MENTION_COLLABORATRICE, SOUS_VOTRE_STATUT } from "../../textes-communs/statut";

export const CLES_GUIDES = [
  "se-developper",
  "facebook-page",
  "medias",
  "textes-medias",
  "dossier-media",
  "publications",
] as const;

export type CleGuide = (typeof CLES_GUIDES)[number];

export function cleGuide(brut: string | undefined): CleGuide | null {
  return (CLES_GUIDES as readonly string[]).includes(brut ?? "") ? (brut as CleGuide) : null;
}

export const RESUMES_GUIDES: Readonly<Record<CleGuide, { titre: string; phrase: string }>> = {
  "se-developper": {
    titre: "Comment me développer",
    phrase: "Des idées à piocher quand vous en avez envie.",
  },
  "facebook-page": {
    titre: "Ma page Facebook professionnelle",
    phrase: "La créer à votre nom, pas à pas.",
  },
  medias: {
    titre: "Faire parler de moi dans les médias",
    phrase: "Radio, journal, mairie : trouver la bonne personne et l'appeler.",
  },
  "textes-medias": {
    titre: "Des textes pour les médias",
    phrase: "Radio, journal, mairie : à adapter avec vos mots.",
  },
  "dossier-media": {
    titre: "Mon dossier pour les médias",
    phrase: "Une page à votre nom, prête à envoyer.",
  },
  publications: {
    titre: "Les publications d'Axion-IA.com",
    phrase: "Voyez-les et partagez-les en un geste.",
  },
};

export interface SectionGuide {
  readonly titre: string;
  readonly phrases?: readonly string[];
  readonly etapes?: readonly string[];
}

/** La couverture est sur « Mes outils de communication » ; outils allumés, elle passe dans « Mon kit réseaux ». */
export const ETAPE_COUVERTURE = "Couverture : téléchargez-la dans « Mes outils de communication ».";
export const ETAPE_COUVERTURE_KIT = {
  avant: "Couverture : téléchargez-la dans « ",
  lien: "Mon kit réseaux",
  apres: " ».",
} as const;

export const GUIDE_FACEBOOK: {
  readonly intro: string;
  readonly sections: readonly SectionGuide[];
} = {
  intro:
    "Une page professionnelle sépare votre activité de votre vie privée. Elle reste à vous. Vous pouvez aussi rester sur votre profil, les deux conviennent.",
  sections: [
    {
      titre: "Créer la page",
      etapes: [
        "Ouvrez Facebook avec votre profil habituel.",
        "Dans le menu, choisissez « Pages », puis « Créer ». Les noms des menus changent parfois.",
        "Nom de la page : votre prénom et votre nom, sans le nom Axion-IA.com. C'est votre page, pas celle de l'entreprise.",
        "Catégorie : par exemple « Service aux entreprises ».",
        "Validez. La page existe.",
      ],
    },
    {
      titre: "La présenter",
      etapes: [
        "Photo de profil : la vôtre. Gardez le logo pour la couverture, jamais sur votre visage.",
        ETAPE_COUVERTURE,
        "Présentation, en deux phrases : « À mon compte, je fais découvrir Axion-IA.com, qui transforme les entreprises ; l'IA est le moyen. Écrivez-moi pour en parler. »",
        "Ajoutez votre bouton de contact : message, e-mail ou téléphone, comme vous préférez.",
      ],
    },
    {
      titre: "La faire vivre",
      etapes: [
        "Invitez les personnes que vous connaissez, sans insister.",
        "Publiez quand vous en avez envie : un visuel de « Mes outils de communication », une publication d'Axion-IA.com, ou quelques mots sur un sujet qui vous parle.",
        "Répondez aux messages quand vous le pouvez. Ne notez jamais le nom d'une entreprise cliente sans son accord.",
      ],
    },
  ],
};

export const GUIDE_MEDIAS: {
  readonly intro: string;
  readonly sections: readonly SectionGuide[];
} = {
  intro:
    "Les médias locaux aiment les personnes du coin qui ont quelque chose à raconter. Vous pouvez les contacter, sans rien demander à personne. Vous parlez en votre nom, pas comme porte-parole.",
  sections: [
    {
      titre: "Trouver la bonne personne",
      etapes: [
        "Radio locale : sur son site, cherchez « contact » ou « la rédaction ».",
        "Journal local : en bas du journal ou du site, l'« ours » donne le nom de la rédaction.",
        "Mairie : le service communication prépare le bulletin municipal.",
        "Sites d'actualité locale : la page « Qui sommes-nous » indique souvent un e-mail.",
        "Télévision locale : la page « Contact » de la chaîne.",
      ],
    },
    {
      titre: "Vérifier avant d'envoyer",
      etapes: [
        "Appelez le standard pour confirmer le nom et la fonction.",
        "Notez la date de votre vérification : les équipes changent.",
        "N'utilisez que des coordonnées professionnelles publiées. N'achetez aucune liste.",
        "Écrivez à une personne à la fois, jamais un envoi en masse. Si elle refuse, arrêtez.",
      ],
    },
    {
      titre: "Au téléphone avec une radio",
      phrases: [
        "« Bonjour, je m'appelle [prénom nom], je suis de [ville]. Je travaille à mon compte et je fais connaître Axion-IA.com, qui aide les entreprises et les associations à se transformer, l'IA étant un moyen. »",
        "« J'aimerais vous proposer un sujet : comment les entreprises d'ici s'y prennent avec l'IA. Est-ce que cela peut vous intéresser ? »",
        "« Je peux vous envoyer une page de présentation. À quelle adresse ? »",
        "Si ce n'est pas le bon moment, remerciez et demandez quand rappeler.",
      ],
    },
    {
      titre: "La télévision",
      phrases: [
        "Une chaîne veut faire un sujet sur Axion-IA.com ? Parlez-lui de vous, puis transmettez-la à l'équipe : Williams Jullin peut répondre au nom de l'entreprise.",
      ],
    },
    {
      titre: "Ce qu'on ne dit pas",
      etapes: [
        "Aucun prix, aucun délai, aucun résultat ni aucune aide financière annoncés.",
        "Aucun nom de client, aucun exemple présenté comme réel.",
        `Vous êtes « Collaborateur » ou « ${MENTION_COLLABORATRICE} », ${SOUS_VOTRE_STATUT}.`,
        "Aucune base de contacts n'est tenue par Axion-IA.com : ceux que vous trouvez restent les vôtres.",
      ],
    },
  ],
};

export interface TexteMedia {
  readonly cle: "radio" | "presse" | "mairie";
  readonly titre: string;
  readonly texte: (nom: string) => string;
}

export const TEXTES_MEDIAS: readonly TexteMedia[] = [
  {
    cle: "radio",
    titre: "Pour une radio",
    texte: (nom) =>
      `Objet : une idée de sujet pour votre antenne\n\nBonjour,\n\nJe m'appelle ${nom}. Je travaille à mon compte et je fais connaître Axion-IA.com. Des dirigeants d'ici travaillent plus, recrutent, et se demandent ce que l'IA peut vraiment changer pour eux.\n\nJe vous propose d'en parler quelques minutes à l'antenne, avec des mots simples et sans vendre quoi que ce soit.\n\nCela vous intéresse ?\n\nBien à vous,\n${nom}`,
  },
  {
    cle: "presse",
    titre: "Pour un journal local",
    texte: (nom) =>
      `Objet : accompagner les entreprises d'ici\n\nBonjour,\n\n[Ville] compte des entreprises et des associations qui veulent mieux s'organiser. Je m'appelle ${nom}. Je travaille à mon compte et je fais connaître Axion-IA.com, qui part de leur fonctionnement réel avant de former et de mettre en place. L'IA est un moyen, jamais le sujet.\n\nJe peux vous en dire davantage si le sujet vous intéresse pour un article.\n\nBien à vous,\n${nom}`,
  },
  {
    cle: "mairie",
    titre: "Pour la mairie",
    texte: (nom) =>
      `Objet : une information pour le bulletin municipal\n\nMadame, Monsieur,\n\nJe m'appelle ${nom}, j'habite [ville]. Je travaille à mon compte et je fais connaître Axion-IA.com, qui accompagne les entreprises, les associations et les collectivités dans leur transformation, l'IA étant un moyen.\n\nSeriez-vous d'accord pour en faire mention dans le bulletin, ou pour m'indiquer le bon interlocuteur ?\n\nJe vous prie d'agréer, Madame, Monsieur, mes salutations distinguées.\n${nom}`,
  },
];

export const GUIDE_SE_DEVELOPPER: {
  readonly intro: string;
  readonly idees: readonly string[];
} = {
  intro: "Vous êtes libre, et rien n'est compté. Piochez ce qui vous plaît, à votre rythme.",
  idees: [
    "Parlez d'Axion-IA.com à une personne que vous connaissez et qui dirige une entreprise ou une association.",
    "Laissez votre carte de visite chez un commerçant ou un partenaire qui l'accepte.",
    "Gardez votre aide-mémoire sur vous avant un rendez-vous.",
    "Partagez une publication d'Axion-IA.com quand elle vous parle.",
    "Racontez votre activité à un média local, avec le guide ci-dessous.",
  ],
};
