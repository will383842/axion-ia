/**
 * G9-11, PR-4 — textes FR du hub `/galerie`, de ses rubriques `?module=` et du
 * bloc « En lien avec ce visuel » des fiches. Module pur, aucun JS client.
 *
 * Chaque texte passe les contrôles de la PR-1 (`__tests__/hub-textes.spec.tsx`) :
 * aucun montant ni chiffre (la licence s'écrit « Creative Commons CC BY »),
 * aucun résultat promis, aucun jargon.
 */

import { LIENS } from "@/server/image-bank/reecriture/faits-autorises";
import { MODULE_LABELS_FR, type Module } from "@/server/image-bank/taxonomy";

export interface QuestionHub {
  question: string;
  answer: string;
}

export interface ContenuHub {
  h1: string;
  /** Titre de la balise `<title>`, sans le suffixe de marque. */
  titre: string;
  meta: string;
  /** 80 à 120 mots ; s'ouvre par une question. */
  intro: string;
  faq: ReadonlyArray<QuestionHub>;
}

/** Libellés publics en mots de dirigeant ; la console garde ceux de la taxonomie. */
export const LIBELLES_PUBLICS_FR: Readonly<Record<Module, string>> = {
  ...MODULE_LABELS_FR,
  interventions: "Formations & interventions",
  implementations: "Mise en place sur mesure",
  "un-a-un": "Coaching individuel",
  graphique: "Infographies",
  logo: "Logo",
  proposition: "Nos propositions",
};

export const TITRES_SECTIONS = {
  images: "Les images",
  parcourir: "Parcourir par thème",
  miseEnPlace: "Mise en place sur mesure : exemples par tâche",
  villes: "Nos villes, région par région",
  offres: "Pour aller plus loin",
  faq: "Questions fréquentes",
} as const;

/**
 * Une phrase d'introduction par section du hub (lot L4), indexée par clé de thème de
 * `@/content/galerie/classement`. Sans chiffre ni résultat promis (contrôlé par `hub-textes.spec.tsx`).
 */
export const INTROS_SECTIONS_FR: Readonly<Record<string, string>> = {
  "formations-ateliers": "Des visuels pour annoncer et expliquer les formations en entreprise.",
  "audit-ia":
    "Des visuels pour comprendre comment un audit repère les tâches à alléger en premier.",
  "coaching-individuel": "Des visuels sur l'accompagnement en tête à tête, à votre rythme.",
  "emails-courrier": "Trier la boîte mail, préparer des réponses, classer le courrier.",
  "devis-factures-relances": "Préparer un devis, remplir une facture, relancer un paiement.",
  "stocks-commandes": "Suivre les stocks et préparer les commandes fournisseurs.",
  "recrutement-arrivee-salarie":
    "Classer des candidatures et préparer l'accueil d'un nouveau salarié.",
  "reunions-comptes-rendus": "Transcrire une réunion et préparer son compte rendu.",
  "veille-marches-publics": "Repérer les appels d'offres et suivre son secteur.",
  "clients-ventes-service-client":
    "Accueillir un client, suivre une demande, ne perdre aucun contact.",
  "tableaux-de-bord-suivi": "Réunir les données et préparer un rapport chaque semaine.",
  infographies: "Des schémas clairs pour expliquer l'IA en réunion.",
  propositions: "Ce que propose Axion-IA.com aux dirigeants, présenté en images.",
  "logo-identite": "Le logo et l'identité d'Axion-IA.com, à télécharger avec leur crédit.",
  villes: "Les images liées à une ville, rangées par région. Nous intervenons partout en France.",
};

export type CleOffre =
  "journeeIa" | "audit" | "formations" | "implementation" | "coaching" | "contact";

export const OFFRES_HUB: ReadonlyArray<{
  cle: CleOffre;
  href: string;
  nom: string;
  texte: string;
}> = [
  {
    cle: "journeeIa",
    href: LIENS.journeeIa,
    nom: "La Journée IA",
    texte: "Audit le matin, formation de vos équipes l'après-midi, dans vos locaux.",
  },
  {
    cle: "audit",
    href: LIENS.audit,
    nom: "Audit IA",
    texte: "Pour savoir quelles tâches alléger en premier.",
  },
  {
    cle: "formations",
    href: LIENS.formations,
    nom: "Formations IA",
    texte: "Pour que vos équipes apprennent sur leurs propres documents.",
  },
  {
    cle: "implementation",
    href: LIENS.implementation,
    nom: "Mise en place sur mesure",
    texte: "Pour ajouter un outil adapté à votre façon de travailler.",
  },
  {
    cle: "coaching",
    href: LIENS.coaching,
    nom: "Coaching individuel",
    texte: "Pour avancer à votre rythme, en tête à tête.",
  },
  {
    cle: "contact",
    href: LIENS.contact,
    nom: "Écrivez-nous",
    texte: "Racontez-nous votre situation, avec vos mots.",
  },
];

export const LIEN_VILLES = { href: LIENS.implantations, nom: "Voir nos implantations" } as const;

export const HUB_GENERAL_FR: ContenuHub = {
  h1: "Banque d’images sur l’IA, CC BY 4.0 sauf images réservées",
  titre: "Images sur l'IA pour les organisations",
  meta: "Des visuels pour expliquer l’IA à votre équipe : Journée IA, audit, formations. À créditer, sauf logos Axion-IA.com et images à droits réservés.",
  intro:
    "Vous entendez parler de l'IA partout, sans savoir par où commencer dans votre entreprise ? Cette banque d'images montre simplement des situations de travail et des pistes concrètes. Elle vient d'Axion IA SAS, entreprise française. Avec ses collaborateurs, elle accompagne les entreprises, associations et collectivités. Les visuels parlent de la Journée IA, des formations, de l'audit, de la mise en place et du coaching. Beaucoup sont réutilisables sous licence Creative Commons CC BY, hors logos d'Axion-IA.com et images à droits réservés. La licence de chaque image est indiquée sur sa page, avec le crédit à citer.",
  faq: [
    {
      question: "Puis-je utiliser ces images pour mon entreprise ?",
      answer:
        "Oui, y compris pour un usage commercial, si la licence indiquée sur sa page est CC BY. Citez alors l'auteur : reprenez le crédit affiché, avec un lien vers la page. Sont exclus : les logos d'Axion-IA.com, tous droits réservés, et les images à droits réservés.",
    },
    {
      question: "Par où commencer quand on découvre l'IA ?",
      answer:
        "Par votre travail de tous les jours : ce qui prend du temps et ce qui se répète. La Journée IA part de là, dans vos locaux.",
    },
    {
      question: "Faut-il des connaissances techniques ?",
      answer:
        "Non. Vous connaissez votre métier, c'est le point de départ. Nous parlons avec vos mots et nous partons de vos propres dossiers.",
    },
  ],
};

export const HUB_PAR_MODULE_FR: Readonly<Record<Module, ContenuHub>> = {
  audits: {
    h1: "Audit IA : les images pour voir où part votre temps",
    titre: "Audit IA en images pour les organisations",
    meta: "Où votre équipe perd-elle du temps ? Parcourez les visuels sur l'audit IA d'Axion-IA.com, utiles à toute entreprise, à créditer, hors images à droits réservés.",
    intro:
      "Vos journées filent entre les dossiers, les relances et les papiers, sans savoir quoi alléger d'abord ? Les visuels de cette rubrique expliquent la démarche d'un audit IA. On regarde comment votre équipe travaille, tâche par tâche. On repère ensuite les pistes où l'IA peut l'aider, puis on les classe par priorité. Le rapport estime ce que chaque piste peut vous faire gagner, d'après votre entreprise. Rien de technique à préparer : vous racontez votre quotidien, avec vos mots. Réutilisez ces images pour présenter la démarche à vos associés ou à votre équipe, en citant l'auteur. Certaines font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.",
    faq: [
      {
        question: "Que regarde un audit IA ?",
        answer:
          "La façon dont votre équipe travaille : demandes des clients, devis, factures, planning. Il repère ce qui prend du temps et vous indique par quoi commencer.",
      },
      {
        question: "Faut-il déjà utiliser l'IA avant un audit ?",
        answer:
          "Non. L'audit part de votre façon de travailler aujourd'hui, même si personne chez vous n'a encore essayé.",
      },
      {
        question: "Qu'est-ce que je reçois à la fin ?",
        answer:
          "Un rapport écrit : les tâches qui pèsent, les pistes classées par priorité et une estimation de ce que chaque piste peut vous apporter.",
      },
    ],
  },
  implementations: {
    h1: "Mise en place de l'IA : des images pour comprendre",
    titre: "Mise en place de l'IA en images",
    meta: "Comment l'IA prend-elle sa place dans une petite entreprise ? Des visuels sur la mise en place sur mesure, à créditer, hors images à droits réservés.",
    intro:
      "Vous avez repéré une tâche pénible, mais personne chez vous n'a le temps de changer la façon de faire ? Cette rubrique illustre la mise en place sur mesure. Nous partons d'un besoin précis, par exemple préparer des réponses aux clients ou classer des documents. L'outil est réglé pour votre métier et s'ajoute, quand c'est possible, aux logiciels que vous utilisez déjà. Votre équipe l'essaie sur ses propres dossiers, puis garde la main sur ce qui part. Ces images aident à expliquer ce chemin à vos salariés. Vous pouvez les reprendre sous licence Creative Commons CC BY. Certaines font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.",
    faq: [
      {
        question: "Faut-il changer de logiciels ?",
        answer:
          "Pas forcément. Nous regardons d'abord ce que vous utilisez déjà et nous ajoutons seulement ce qui sert votre besoin.",
      },
      {
        question: "Qui garde la décision quand l'IA prépare un document ?",
        answer: "Vous et votre équipe. L'outil prépare, une personne relit, corrige et envoie.",
      },
      {
        question: "Par quel chantier démarrer ?",
        answer:
          "Par une tâche qui revient souvent et que tout le monde connaît. Un début modeste permet à l'équipe de prendre ses repères.",
      },
    ],
  },
  interventions: {
    h1: "Formations IA : des images pour vos équipes",
    titre: "Formations IA en images pour organisations",
    meta: "Envie que vos salariés essaient l'IA sur leurs propres dossiers ? Les visuels de nos formations, à créditer en les reprenant, hors images à droits réservés.",
    intro:
      "Certains salariés essaient l'IA dans leur coin, d'autres n'osent pas : comment avancer ensemble ? Les visuels réunis ici parlent de formations et d'interventions en entreprise. Chacun apprend à se servir d'un outil comme ChatGPT ou Claude sur les documents de son métier. On apprend aussi à relire une réponse et à protéger les informations sensibles. Avec la Journée IA, l'audit a lieu le matin et la formation l'après-midi, dans vos locaux. Chaque participant reçoit une attestation. Ces images peuvent annoncer une réunion interne ou illustrer un article, à condition de citer leur auteur. Certaines font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.",
    faq: [
      {
        question: "Les débutants peuvent-ils suivre une formation IA ?",
        answer:
          "Oui. La formation convient aux personnes qui découvrent l'IA. On avance à partir de leurs propres tâches.",
      },
      {
        question: "Sur quels documents travaillent les participants ?",
        answer:
          "Sur les leurs : courriers, comptes rendus, tableaux. Ce qu'ils essaient pendant la séance peut resservir au travail.",
      },
      {
        question: "Les participants reçoivent-ils une attestation ?",
        answer: "Avec la Journée IA, chaque personne formée l'après-midi reçoit son attestation.",
      },
    ],
  },
  "un-a-un": {
    h1: "Coaching individuel IA : les images pour le dirigeant",
    titre: "Coaching individuel IA en images",
    meta: "Vous voulez apprendre à votre rythme, sur vos propres sujets ? Les visuels du coaching individuel Axion-IA.com, à créditer, hors images à droits réservés.",
    intro:
      "Vous préférez poser vos questions au calme, sans votre équipe, avant de décider quoi que ce soit ? Cette rubrique rassemble les images consacrées au coaching individuel. En tête à tête, on part de vos dossiers du moment. Un courrier délicat, une offre à préparer, des chiffres à relire. Vous essayez, vous corrigez, puis vous retenez les gestes qui vous servent vraiment. L'IA vient en appui, la décision reste la vôtre. Pour en parler autour de vous, reprenez ces visuels sous licence Creative Commons CC BY, avec leur crédit. Certains font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.",
    faq: [
      {
        question: "À qui s'adresse le coaching individuel ?",
        answer:
          "Au dirigeant ou à une personne clé qui veut apprendre à son rythme, sur ses propres sujets.",
      },
      {
        question: "Que préparer avant la première séance ?",
        answer:
          "Quelques tâches qui vous prennent du temps et des documents sur lesquels vous aimeriez essayer. Rien de technique.",
      },
      {
        question: "Coaching ou formation d'équipe : que choisir ?",
        answer:
          "Le coaching sert à avancer seul sur vos sujets. La formation sert quand plusieurs personnes doivent prendre les mêmes repères.",
      },
    ],
  },
  graphique: {
    h1: "Infographies et schémas sur l'IA en entreprise",
    titre: "Infographies sur l'IA en entreprise",
    meta: "Un schéma aide à expliquer l'IA en réunion. Parcourez nos infographies sur l'IA en entreprise, à télécharger et à créditer, hors images à droits réservés.",
    intro:
      "Comment expliquer l'IA à une équipe sans long discours ni mots compliqués ? Un schéma clair suffit souvent à lancer la discussion. Cette rubrique regroupe des infographies sur l'organisation du travail, les étapes d'un projet et les points de vigilance. Affichez-en une en réunion, glissez-la dans un support ou ajoutez-la à un article. Lisez-la avec votre équipe, puis comparez avec votre propre façon de faire. Sous licence Creative Commons CC BY, vous pouvez les adapter, en créditant leur auteur et en signalant vos changements. Certaines font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.",
    faq: [
      {
        question: "Puis-je modifier une infographie ?",
        answer:
          "Oui, si la licence indiquée sur sa page est Creative Commons CC BY, donc hors images à droits réservés. Citez l'auteur et indiquez que vous l'avez modifiée.",
      },
      {
        question: "Puis-je l'ajouter à une présentation interne ?",
        answer:
          "Oui. Placez le crédit près de l'image ou sur la page des sources de votre présentation.",
      },
      {
        question: "Les schémas décrivent-ils mon entreprise ?",
        answer:
          "Non, ils donnent des repères généraux. Pour regarder votre situation, un audit part de votre façon de travailler.",
      },
    ],
  },
  logo: {
    h1: "Le logo Axion-IA.com, prêt à télécharger",
    titre: "Télécharger le logo, tous droits réservés",
    meta: "Vous citez Axion-IA.com ? Téléchargez le logo en plusieurs formats. Logo Axion-IA.com : tous droits réservés, usage de presse et de citation autorisé.",
    intro:
      "Vous préparez un article, une annonce ou un programme qui mentionne Axion-IA.com et il vous faut le bon logo ? Cette rubrique rassemble les logos de la marque. Axion IA SAS est une entreprise française. Avec ses collaborateurs, elle aide les entreprises, associations et collectivités à passer à l'IA. Prenez de préférence le fichier tel quel, sans l'étirer, pour que chacun le reconnaisse. Logo Axion-IA.com : tous droits réservés, usage de presse et de citation autorisé. Ajouter ce logo à votre support ne signifie pas qu'Axion-IA.com approuve son contenu. En cas de doute sur un usage, écrivez-nous avant de publier.",
    faq: [
      {
        question: "Puis-je réutiliser le logo ?",
        answer:
          "Logo Axion-IA.com : tous droits réservés, usage de presse et de citation autorisé.",
      },
      {
        question: "Afficher le logo vaut-il partenariat ?",
        answer:
          "Non. Afficher le logo ne crée aucun partenariat et ne vaut pas approbation de votre contenu.",
      },
      {
        question: "Comment vous joindre pour un article ?",
        answer: "Par la page contact. Précisez votre sujet et votre date de parution.",
      },
    ],
  },
  proposition: {
    h1: "Ce que nous proposons, en images",
    titre: "Nos propositions en images pour dirigeants",
    meta: "Que propose Axion-IA.com aux dirigeants ? Journée IA, audit, formations, mise en place et coaching en images, à créditer, hors images à droits réservés.",
    intro:
      "Qu'est-ce qu'une entreprise comme la vôtre peut attendre, concrètement, d'un accompagnement sur l'IA ? Cette rubrique résume en images ce qu'Axion-IA.com propose. La Journée IA réunit un audit le matin et la formation de vos équipes l'après-midi, dans vos locaux. Elle s'adresse aux entreprises, associations et collectivités. Les autres prestations existent seules : audit, formations, mise en place sur mesure ou coaching individuel. Le but : moins de tâches répétitives et plus de temps pour votre métier. Reprenez ces visuels pour en discuter avec vos associés, en citant leur auteur. Certains font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.",
    faq: [
      {
        question: "Faut-il prendre toutes les prestations ?",
        answer: "Non. Chacune peut être choisie seule, ou dans un plan d'ensemble.",
      },
      {
        question: "En quoi consiste la Journée IA ?",
        answer:
          "Le matin, un audit et un point avec le dirigeant. L'après-midi, vos équipes se forment sur leurs propres dossiers.",
      },
      {
        question: "Intervenez-vous loin des grandes villes ?",
        answer: "Oui, partout en France.",
      },
    ],
  },
  ville: {
    h1: "L'IA près de chez vous : les images par ville",
    titre: "Images par ville sur l'IA en entreprise",
    meta: "Votre entreprise est loin d'une grande métropole ? Nous venons partout en France. Parcourez les visuels par ville, à créditer, hors images à droits réservés.",
    intro:
      "Vous vous demandez si un accompagnement sur l'IA peut venir jusqu'à votre atelier, votre boutique ou vos bureaux ? Cette rubrique réunit les visuels liés à des villes et à leurs environs. Une image porte le nom d'un lieu, mais l'accompagnement n'est pas réservé à ces villes. Notre entreprise française intervient partout en France, avec ses collaborateurs. La Journée IA se déroule dans les locaux de votre entreprise. Vous préparez une présentation locale ou un article sur votre territoire ? Reprenez ces images sous licence Creative Commons CC BY, avec leur crédit. Certaines font exception, dont les images à droits réservés : la licence de chaque image est indiquée sur sa page.",
    faq: [
      {
        question: "Ma commune n'apparaît pas : pouvez-vous venir ?",
        answer:
          "Oui. Nous intervenons partout en France, que votre commune figure ou non dans la rubrique.",
      },
      {
        question: "Où se déroule la Journée IA ?",
        answer: "Chez vous, pour partir de votre façon de travailler et de vos propres dossiers.",
      },
      {
        question: "Où voir les villes présentées sur le site ?",
        answer: "La page des implantations les rassemble, région par région.",
      },
    ],
  },
};

/** Bloc « En lien avec ce visuel » des fiches (modules qui ont une page service). */
export const CONTEXTE_MODULE_FR: Readonly<
  Partial<Record<Module, { href: string; label: string; blurb: string; cta: string }>>
> = {
  audits: {
    href: LIENS.audit,
    label: "Audit IA",
    blurb:
      "Ce visuel se rattache à l'audit IA : on regarde comment votre équipe travaille, puis on classe les pistes où l'IA peut l'aider.",
    cta: "Découvrir l'audit IA",
  },
  implementations: {
    href: LIENS.implementation,
    label: "Mise en place sur mesure",
    blurb:
      "Ce visuel se rattache à la mise en place sur mesure : un outil réglé pour votre métier, que votre équipe essaie sur ses propres dossiers.",
    cta: "Voir la mise en place sur mesure",
  },
  interventions: {
    href: LIENS.formations,
    label: "Formations IA",
    blurb:
      "Ce visuel se rattache aux formations IA : vos équipes apprennent à s'en servir sur leurs propres documents, en partant de leur métier.",
    cta: "Voir les formations",
  },
  proposition: {
    href: LIENS.contact,
    label: "Nos propositions",
    blurb:
      "Ce visuel présente une proposition d'Axion-IA.com aux dirigeants. Pour savoir laquelle convient à votre situation, racontez-nous votre quotidien avec vos mots.",
    cta: "Nous écrire",
  },
  graphique: {
    href: LIENS.journeeIa,
    label: "Infographies",
    blurb:
      "Ce visuel explique l'IA en quelques schémas clairs. La Journée IA part de la même idée : expliquer simplement, puis travailler sur vos propres dossiers.",
    cta: "Découvrir la Journée IA",
  },
  "un-a-un": {
    href: LIENS.coaching,
    label: "Coaching individuel",
    blurb:
      "Ce visuel se rattache au coaching individuel : un collaborateur d'Axion-IA.com avance avec vous, à votre rythme, sur vos sujets.",
    cta: "Voir le coaching individuel",
  },
};

/**
 * IMAGES-153 — précision de licence affichée à côté de la licence CC BY. Volontairement hors des textes
 * éditoriaux des vues : ceux-ci ne parlent jamais de la façon dont une image est créée (contrôle PR-1).
 */
export const MENTION_SANS_LICENCE_IA = "Les images faites par IA n’annoncent aucune licence.";
