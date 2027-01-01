/**
 * Textes de la page /fr/catalogue v2027 (catalogue 2027 en ligne, REFONTE-526). Aucun texte dans les composants.
 * Montants : jetons seulement, résolus par `resoudre()` (prix de La Journée IA et seuil, sources uniques du site).
 */
import { getFormationsV2ByCategorie, getSeminairesV2 } from "@/content/formations/catalog-v2";
import { CONDITION_GARANTIE } from "@/content/journee-ia-commun";
import type { NomPictoTrait } from "@/components/pages-2027/socle/PictoTrait";

import { resoudre } from "../../_v2027/contenu-2027";
import { descriptionPublique, nomPublic } from "../../formations/_v2027/fiche-donnees";

/** Typographie française : espaces insécables avant la ponctuation double et dans les guillemets. */
const t = (texte: string): string =>
  resoudre(texte)
    .replace(/ ([:»])/g, "\u00a0$1")
    .replace(/ ([;?!])/g, "\u202f$1")
    .replace(/« /g, "«\u00a0");

export const DATE_MAJ_ISO = "2027-01-01";
export const DATE_MAJ_LISIBLE = "1er janvier 2027";

export const LIEN_PDF = {
  href: "/imprimes/catalogue-2027-axion-ia.pdf",
  pages: 48,
  poids: "7,3 Mo",
} as const;

const VISUELS = "/refonte/pages/catalogue";
export const COUVERTURE = {
  src: `${VISUELS}/couverture.svg`,
  largeur: 960,
  hauteur: 636,
} as const;

/** Pas de tiret long sur la page : deux titres du catalogue en portent un, remplacé à l'affichage seulement. */
const sansTiretLong = (texte: string) => texte.replace(/ — /g, " : ");

const ficheDe = (f: Parameters<typeof nomPublic>[0]) => ({
  href: `/fr/formations/${f.slugFr}`,
  nom: t(sansTiretLong(nomPublic(f))),
  description: t(sansTiretLong(descriptionPublique(f))),
});

export const GROUPES_FORMATIONS = [
  { nom: "Pour tous", fiches: getFormationsV2ByCategorie("generale").map(ficheDe) },
  { nom: "Par métier", fiches: getFormationsV2ByCategorie("metier").map(ficheDe) },
  { nom: "Par secteur", fiches: getFormationsV2ByCategorie("secteur").map(ficheDe) },
  { nom: "Séminaire", fiches: getSeminairesV2().map(ficheDe) },
];
export const FICHES_FORMATIONS = GROUPES_FORMATIONS.flatMap((g) => g.fiches);
export const NB_FORMATIONS = FICHES_FORMATIONS.length;

export const META = {
  titre: "Catalogue IA 2027 : audit, formations, automatisations",
  description: `Le catalogue 2027 d'Axion-IA.com : La Journée IA, audit, mise en place, automatisations et ${NB_FORMATIONS} formations, partout en France. À lire en ligne ou en PDF.`,
} as const;

export const HERO = {
  fil: "Catalogue",
  h1: { avant: t("Catalogue IA 2027 : ce que nous faisons "), accent: "pour vous" },
  ligne: t("Nous transformons votre entreprise. L’IA est le moyen."),
  court: "Plus de rentabilité, moins de charges.",
  telecharger: "Télécharger le catalogue",
  pdf: t(`PDF, ${LIEN_PDF.pages} pages, ${LIEN_PDF.poids}`),
} as const;

export const EN_BREF = t(
  "Axion-IA.com met l’IA au travail dans les TPE, PME, associations et collectivités, partout en France. Cinq offres, chacune se prend seule : La Journée IA, l’audit IA approfondi, la mise en place de l’IA, les automatisations et les formations IA.",
);

export const BUTS = {
  titre: { avant: "Ce que nous ", accent: "visons", apres: " avec vous" },
  intro: t(
    "Tout résultat se lit dans les comptes. Tout chiffre des comptes vient du travail de tous les jours. Nous relions les deux : une ligne qui pèse, une façon de travailler à changer.",
  ),
  liste: [
    { picto: "courbe", texte: "Des marges plus hautes" },
    { picto: "equipe", texte: "Des charges de personnel plus légères" },
    { picto: "cible", texte: "Plus de chiffre d’affaires" },
    { picto: "boucle", texte: "Plus de productivité" },
    { picto: "etincelle", texte: "Plus de rentabilité, donc plus d’argent sur le compte" },
  ] as ReadonlyArray<{ picto: NomPictoTrait; texte: string }>,
  associations: t("Association ou collectivité : un budget tenu, du temps rendu à votre mission."),
} as const;

const CARTE = "/refonte/pages/accueil/visuels/dir-a";

export const OFFRES = {
  titre: { avant: "Nos cinq offres. Chacune se prend ", accent: "seule", apres: "." },
  surDevis: "Sur devis",
  prix: t("{{PRIX}}"),
  phare: "Notre offre phare",
  liste: [
    {
      nom: "La Journée IA",
      href: "/fr/journee-ia",
      image: `${CARTE}/carte-journee-ia.svg`,
      phrase: t("Audit le matin, formation l’après-midi."),
    },
    {
      nom: "Audit IA approfondi",
      href: "/fr/audit",
      image: `${CARTE}/carte-audit.svg`,
      phrase: "Savoir où votre entreprise gagne de la marge et du temps.",
    },
    {
      nom: "Mise en place de l’IA",
      href: "/fr/implementation",
      image: `${CARTE}/carte-mise-en-place-ia.svg`,
      phrase: "L’IA branchée sur vos outils, vos équipes accompagnées.",
    },
    {
      nom: "Automatisations",
      href: "/fr/implementation/par-fonction",
      image: `${CARTE}/carte-automatisations.svg`,
      phrase: "Vos tâches répétitives faites par l’IA, fonction par fonction.",
    },
    {
      nom: "Formations IA",
      href: "/fr/formations",
      image: `${CARTE}/carte-formations.svg`,
      phrase: "Plus d’activité avec la même équipe, formée à bien utiliser l’IA.",
    },
  ],
  aussi: t("Aussi :"),
  autres: [
    { nom: "Coaching IA", href: "/fr/un-a-un" },
    { nom: "Sites web IA", href: "/fr/sites-web-augmentes" },
  ],
} as const;

export interface Situation {
  nom: string;
  citation: string;
  image: string;
  hauteur: 340 | 400;
  intro: string;
  autres: string;
  commencons: string;
  regarde: ReadonlyArray<string>;
  exemple: string;
  rappel?: string;
  lien: { href: string; libelle: string };
  apresLien?: string;
}

const SCENE = `${VISUELS}/situations`;
const situation = (s: Situation): Situation => ({
  ...s,
  citation: t(`« ${s.citation} »`),
  intro: t(s.intro),
  autres: s.autres ? t(s.autres) : "",
  commencons: t(s.commencons),
  regarde: s.regarde.map(t),
  exemple: t(s.exemple),
  ...(s.rappel ? { rappel: t(s.rappel) } : {}),
  ...(s.apresLien ? { apresLien: t(s.apresLien) } : {}),
});

export const SITUATIONS = {
  titre: { avant: "Que voulez-vous ", accent: "changer", apres: "\u202f?" },
  intro: "Partez de ce que vous vivez.",
  commencons: "Nous commençons",
  regarde: "Ce que nous regardons",
  exemple: "Un exemple",
  mention: "Exemple type, non tiré d’un client réel.",
  commencez: "Commencez ici",
  groupes: [
    {
      nom: "Vous voulez avancer",
      liste: [
        situation({
          nom: "Vous développer",
          citation: "J’ai du travail, mais je ne peux pas en prendre plus.",
          image: `${SCENE}/p05-developper.svg`,
          hauteur: 400,
          intro:
            "Vous refusez des chantiers faute de bras au bureau. Commençons par ce qui sature.",
          autres:
            "« Si je recrute, je ne suis pas sûr de tenir. » « Je veux ouvrir un deuxième site. »",
          commencons:
            "Par ce qui bloque la croissance : la tâche qui sature en premier quand les commandes montent.",
          regarde: [
            "Le plan de charge",
            "Une simulation avant d’embaucher ou d’investir",
            "Le dossier de prêt",
            "La formation des nouveaux",
          ],
          exemple:
            "Une embauche se compare sur plusieurs hypothèses avant de décider. Vous fixez les hypothèses et vous décidez seul de recruter ou non.",
          lien: { href: "/fr/journee-ia", libelle: "La Journée IA" },
        }),
        situation({
          nom: "Retrouver de la marge",
          citation: "Je travaille plus et il me reste moins.",
          image: `${SCENE}/p06-marge.svg`,
          hauteur: 340,
          intro:
            "Vos matières ont augmenté. Vos prix, pas encore. L’objectif : que l’écart se voie.",
          autres:
            "« Mes ventes montent, pas mon résultat. » « Je ne sais pas ce que je gagne sur chaque affaire. »",
          commencons:
            "Par les comptes : où la marge se perd, produit par produit, chantier par chantier, client par client.",
          regarde: [
            "Les prix de vos fournisseurs",
            "La sous-traitance et le plan de charge",
            "Les travaux non facturés",
            "Les stocks",
          ],
          exemple:
            "Voyez ce que rapporte vraiment chaque produit avant de revoir un prix. La direction valide les règles de calcul des coûts.",
          lien: { href: "/fr/audit", libelle: "Audit IA approfondi" },
        }),
        situation({
          nom: "Gagner des clients",
          citation: "On ne relance jamais.",
          image: `${SCENE}/p07-clients.svg`,
          hauteur: 340,
          intro:
            "La demande arrive le samedi soir. Lundi, votre concurrent a déjà répondu. L’objectif : que la première réponse vienne de vous.",
          autres:
            "« Des demandes arrivent le soir, on répond trop tard. » « Je n’ai pas le temps de répondre aux appels d’offres. »",
          commencons:
            "Par le chemin d’une demande, du premier message à la signature : là où elle attend, là où elle se perd.",
          regarde: ["La première réponse", "Le devis", "La relance", "Les appels d’offres"],
          exemple:
            "Un assistant sur votre site répond le soir avec vos informations. Vous validez les informations diffusées ; tout prix ou délai non prévu est traité par une personne.",
          lien: { href: "/fr/implementation", libelle: "Mise en place de l’IA" },
        }),
      ],
    },
    {
      nom: "Quelque chose coince",
      liste: [
        situation({
          nom: "Garder vos clients",
          citation: "Mes habitués ne reviennent plus.",
          image: `${SCENE}/p08-garder.svg`,
          hauteur: 340,
          intro: "Un client qui s’en va prévient rarement. Ses commandes, elles, préviennent.",
          autres: "« J’ai perdu un gros client et je ne l’ai pas vu venir. »",
          commencons:
            "Par les faits : qui est parti, depuis quand, ce qu’il pesait. Puis par ce qui se passe après la vente.",
          regarde: [
            "Les commandes qui baissent",
            "Le suivi après la vente",
            "Les contrats à renouveler",
            "Le poids de vos plus gros clients",
          ],
          exemple:
            "Remplacer un gros client perdu et surveiller votre dépendance. La direction décide du plan et des tarifs ; le commercial choisit les prospects.",
          lien: { href: "/fr/journee-ia", libelle: "La Journée IA" },
        }),
        situation({
          nom: "Trésorerie tendue",
          citation: "Je regarde ma banque tous les matins.",
          image: `${SCENE}/p09-tresorerie.svg`,
          hauteur: 340,
          intro:
            "Quand la trésorerie se tend, on commence par ce qui pèse le plus et par ce qui tarde à rentrer.",
          autres:
            "« J’ai du travail et pas d’argent sur le compte. » « Je ne sais pas si je passe la fin du mois. »",
          commencons:
            "Par ce qui est fait et pas encore facturé, ce qui est facturé et pas encore payé.",
          regarde: [
            "La facture dès la fin du travail",
            "Les rappels",
            "Les stocks",
            "La trésorerie vue plusieurs semaines à l’avance",
          ],
          exemple:
            "Anticipez les trous de trésorerie plusieurs semaines à l’avance. Vous ajustez les hypothèses : retards probables, grosses entrées exceptionnelles.",
          rappel:
            "Des solutions existent, et plus on en parle tôt, plus il y a de choix. Des dettes que vous ne pouvez plus payer ? Voyez tout de suite votre expert-comptable, un avocat ou le tribunal.",
          lien: { href: "/fr/appel", libelle: "Un échange gratuit." },
          apresLien: "Nous vous dirons franchement si c’est le bon moment.",
        }),
        situation({
          nom: "Vous faire payer",
          citation: "Je passe mon temps à réclamer mon argent.",
          image: `${SCENE}/p10-payer.svg`,
          hauteur: 340,
          intro: "Vous avez fait le travail. Vous n’avez pas à financer votre client.",
          autres: "« Je n’ose pas relancer, j’ai peur de le perdre. »",
          commencons:
            "Par le trajet d’une facture, de la fin du travail à l’encaissement : chaque jour d’attente a une cause.",
          regarde: [
            "La facture qui part",
            "Les rappels",
            "Le lien de paiement",
            "Le client qui paie de plus en plus tard",
          ],
          exemple:
            "Chaque facture échue a sa relance préparée, au bon ton. Le rappel courtois, validé au départ, part seul ; les relances fermes et les cas sensibles attendent votre accord.",
          lien: {
            href: "/fr/implementation/par-fonction",
            libelle: "Facturer, encaisser, anticiper",
          },
        }),
        situation({
          nom: "Charges de personnel",
          citation: "Les salaires et les charges sociales mangent tout.",
          image: `${SCENE}/p11-charges.svg`,
          hauteur: 340,
          intro:
            "Vos charges de personnel pèsent trop lourd ? Nous cherchons ce qui les gonfle : heures supplémentaires, intérim, travail fait deux fois. C’est par là que la ligne peut baisser.",
          autres: "",
          commencons:
            "Par les heures supplémentaires, l’intérim et le travail fait deux fois. L’organisation de votre équipe reste votre décision.",
          regarde: [
            "Les heures supplémentaires",
            "L’intérim",
            "Le travail fait deux fois",
            "La sous-traitance",
          ],
          exemple:
            "La facture de l’agence d’intérim comparée aux heures validées. Le responsable valide les relevés d’heures, puis décide de contester ou d’accepter la facture de l’agence.",
          rappel:
            "Si votre entreprise a un comité social et économique, c’est à vous de l’informer et de le consulter quand la loi le prévoit, avant la mise en place ; nous vous le rappelons par écrit dans la proposition.",
          lien: { href: "/fr/journee-ia", libelle: "La Journée IA" },
        }),
      ],
    },
  ],
} as const;

const JOURNEE_SCENES = "/refonte/pages/journee-ia";

export const JOURNEE = {
  titre: { avant: t("La Journée IA, notre offre "), accent: "phare" },
  intro: t("En une journée, trouvez où gagner plus et mettez vos équipes à l’IA."),
  constat: "Vous travaillez plus. Il ne vous reste pas plus.",
  moments: [
    {
      titre: "Le matin, l’audit de votre entreprise.",
      texte:
        "Nous faisons le point avec vous et vos responsables de service, puis nous allons voir là où il y a le plus à gagner. Et vos comptes, si vous le voulez.",
      image: `${JOURNEE_SCENES}/scene-matin.svg`,
    },
    {
      titre: "L’après-midi, la formation de vos équipes.",
      texte:
        "Nous formons vos équipes à bien utiliser l’IA, jusqu’à 15 personnes, même si elles partent de zéro.",
      image: `${JOURNEE_SCENES}/scene-apres-midi.svg`,
    },
  ],
  pourQui: t(
    "Pour les entreprises, associations, collectivités et administrations. Que vous soyez seul ou que vous dirigiez plusieurs services. Partout en France, dans vos locaux.",
  ),
  recevez: "Ce que vous recevez",
  liste: [
    t(
      "Une vue d’ensemble de votre entreprise : ce qui la freine, ce qui lui coûte, ce qui peut lui rapporter plus.",
    ),
    "L’équipe formée l’après-midi, jusqu’à 15 personnes, avec une attestation par personne.",
    "Le Bras droit IA, votre assistant intelligent, mis à votre disposition dès la fin de votre Journée IA.",
    t("Le kit règles d’usage de l’IA : des règles écrites, communes à toute l’équipe."),
    "Votre entreprise présentée sur Axion-IA.com, avec un lien vers votre site, avec votre accord écrit.",
  ],
  prix: t("{{PRIX}} la journée, dans vos locaux, partout en France."),
  compris:
    "Audit, formation, attestations, rapport chiffré et déplacement compris. Jusqu’à 15 personnes ; au-delà, sur devis.".replace(
      " ;",
      "\u202f;",
    ),
  garantie: {
    seuil: t("Au moins {{SEUIL}} HT de gains identifiés par an."),
    sinon: "Sinon, la journée est remboursée intégralement.",
    condition: CONDITION_GARANTIE,
    demande: "Remboursement sur demande écrite.",
    liens: [
      { href: "/fr/journee-ia#conditions", libelle: "Les conditions" },
      { href: "/fr/conditions-generales#article-47", libelle: "CGV, article 47" },
    ],
  },
  avant: "Avant la journée",
  etapes: ["Un échange gratuit", "Un devis écrit", "Votre signature", "La journée"],
  preparer: t(
    "Rien à préparer, aucune connaissance de l’IA requise. Plusieurs sites ou services ? Nous fixons avec vous, avant la journée, ceux que nous regardons en premier.",
  ),
  apres: t(
    "Après la journée : formations, automatisations, accompagnement du dirigeant, sites et outils sur mesure. Vous choisissez la suite, nous pouvons la réaliser avec vous.",
  ),
  voir: "Voir La Journée IA",
} as const;

const exemple = (titre: string, decidez: string) => ({ titre: t(titre), decidez: t(decidez) });

export const AUTOMATISATIONS = {
  titre: { avant: t("Vos tâches, fonction par "), accent: "fonction" },
  intro: "L’IA prend les tâches répétitives. Vos équipes gardent les décisions.",
  fonctions: [
    ["Service client", "La même équipe répond plus vite.", "Une réponse jour et nuit.", "courrier"],
    ["Ventes", "La même équipe relance plus tôt.", "Des devis qui partent à l’heure.", "courbe"],
    [
      "Marketing",
      "La même équipe publie plus souvent.",
      "Des publications prêtes à relire.",
      "porteVoix",
    ],
    [
      "Administratif",
      "La même équipe ressaisit moins.",
      "Les données se recopient moins à la main.",
      "stylo",
    ],
    [
      "Ressources humaines",
      "La même équipe accueille mieux.",
      "Des candidatures résumées, des arrivées préparées.",
      "equipe",
    ],
    ["Données", "La même équipe pilote plus juste.", "Votre activité d’un coup d’œil.", "oeil"],
    ["Métier", "La même équipe planifie mieux.", "L’IA dans votre métier.", "calendrier"],
    [
      "Communication interne",
      "La même équipe retrouve plus vite.",
      "Chacun sait où chercher.",
      "recherche",
    ],
  ] as ReadonlyArray<readonly [string, string, string, NomPictoTrait]>,
  decidez: t("Vous décidez :"),
  familles: [
    {
      nom: "Facturer, encaisser, anticiper",
      exemples: [
        exemple(
          "La facture est préparée dès que le travail est terminé",
          "Le responsable relit et envoie, ou fixe une règle d’envoi direct pour les cas simples.",
        ),
        exemple(
          "Repérez chaque semaine le travail fait mais pas encore facturé",
          "La personne en charge de la facturation décide, ligne par ligne, quoi facturer.",
        ),
        exemple(
          "Chaque facture échue a sa relance préparée, au bon ton",
          "Le rappel courtois, validé au départ, part seul ; les relances fermes et les cas sensibles attendent votre accord.",
        ),
        exemple(
          "Une facture que le client peut régler d’un clic, avec des rappels suivis",
          "Vous pouvez suspendre ou adapter les règles d’envoi des rappels à tout moment.",
        ),
        exemple(
          "Anticipez les trous de trésorerie plusieurs semaines à l’avance",
          "Vous ajustez les hypothèses : retards probables, grosses entrées exceptionnelles.",
        ),
        exemple(
          "Voyez l’argent retenu par les articles qui ne bougent plus",
          "La direction choisit quoi brader, retourner ou garder.",
        ),
      ],
    },
    {
      nom: "Répondre, deviser, organiser",
      exemples: [
        exemple(
          "La demande reçue par mail devient un devis à relire",
          "Vous relisez, ajustez et envoyez ; rien ne part sans votre accord.",
        ),
        exemple(
          "Un assistant sur votre site répond le soir avec vos informations",
          "Vous validez les informations diffusées ; tout prix ou délai non prévu est traité par une personne.",
        ),
        exemple(
          "Vos devis en attente, rangés du plus gros au plus petit",
          "Chaque relance attend votre validation : vous la modifiez, l’envoyez ou l’écartez.",
        ),
        exemple(
          "Chaque matin, les annonces de marchés qui répondent à vos critères",
          "Pour chaque annonce, y aller, regarder plus tard ou laisser.",
        ),
        exemple(
          "Les factures fournisseurs comparées à ce que vous avez reçu",
          "L’acheteur tranche sur chaque écart signalé et décide de réclamer ou d’accepter.",
        ),
        exemple(
          "Les consignes de l’entreprise retrouvées avec leur source",
          "Un responsable valide les documents qui font foi ; chaque réponse indique sa source.",
        ),
      ],
    },
  ],
  mention: t(
    "Exemples types, non tirés de clients réels. Mise en place : sur devis, après un échange.",
  ),
  lien: "Voir les automatisations par fonction",
  href: "/fr/implementation/par-fonction",
} as const;

export const FORMATIONS = {
  titre: { avant: `Nos ${NB_FORMATIONS} `, accent: "formations" },
  lien: "Voir toutes les formations",
} as const;

export const PUBLICS = {
  titre: { avant: "Pour qui, et partout en ", accent: "France" },
  liste: [
    [
      "Vous travaillez seul",
      "Vous faites tout vous-même. Et si votre chiffre d’affaires pouvait grandir sans embauche ?",
    ],
    [
      "Vous tenez votre entreprise à deux",
      "Et si elle pouvait tourner un jour sans que tout repose sur vous deux ?",
    ],
    ["Vous avez plusieurs services", "Chaque offre se prend seule, ou avec les autres."],
    [
      "Associations et fédérations",
      "Le même dossier de subvention chaque année : la trame se garde, vous ajoutez ce qui a changé.",
    ],
    [
      "Collectivités et administrations",
      "Une charte d’usage de l’IA écrite avec vos agents, que vous pouvez présenter au conseil. La décision reste la vôtre.",
    ],
  ].map(([nom, texte]) => ({ nom: nom!, texte: t(texte!) })),
  villes: t(
    "Partout en France : Paris, Lyon, Marseille, Toulouse, Bordeaux, Lille, Nantes, Grenoble et ailleurs.",
  ),
  quiTitre: "Qui nous sommes",
  qui: "Axion-IA.com, une entreprise et ses équipes, fondée par Williams Jullin. Nous partons de vos comptes et de votre façon de travailler.",
} as const;

export const PDF = {
  titre: { avant: "Le catalogue à ", accent: "garder" },
  detail: t(`${LIEN_PDF.pages} pages, PDF, ${LIEN_PDF.poids}`),
  bouton: "Télécharger le catalogue",
} as const;

export const QUESTIONS = {
  titre: { avant: "Vos questions, nos réponses ", accent: "franches" },
  liste: [
    [
      "Suis-je trop petit pour l’IA ?",
      "Quand vous êtes seul, chaque heure reprise peut être une heure vendue. C’est là que chaque tâche allégée compte le plus. Commençons par un échange : il est gratuit.",
    ],
    [
      "Et si je n’ai pas le temps ?",
      "C’est le sujet. La Journée IA tient en une journée : nous regardons votre entreprise dans son ensemble, et vous savez par quoi commencer. Le premier pas est un échange avec une personne de l’équipe.",
    ],
    [
      "Allez-vous supprimer des postes ?",
      "L’organisation de votre équipe reste votre décision. Ce que nous cherchons : plus d’activité avec la même équipe, moins d’heures supplémentaires, moins d’intérim, moins de sous-traitance.",
    ],
    [
      "Mon expert-comptable s’en occupe déjà, pourquoi vous ?",
      "Il tient et révise vos comptes, et cela ne change pas. Nous, nous partons de ces comptes pour changer la façon dont le travail se fait. Nous travaillons volontiers avec lui.",
    ],
    [
      "Combien cela coûte ?",
      "La Journée IA : {{PRIX}}, avec tout ce qu’elle comprend. L’audit IA approfondi, les formations et la mise en place : sur devis, après un échange.",
    ],
    [
      "Et mes données ?",
      "Ce que l’on confie à l’IA, et ce que l’on ne lui confie jamais, s’écrit avec vous avant de commencer.",
    ],
    [
      "L’IA peut-elle se tromper ?",
      "Oui. C’est pour cela qu’elle prépare et qu’une personne valide.",
    ],
  ].map(([q, r]) => ({ q: t(q!), r: t(r!) })),
  limites: t(
    "Nous ne remplaçons ni votre expert-comptable ni votre avocat. Nous agissons sur ce que nous connaissons : l’organisation, les outils et le temps de vos équipes.",
  ),
} as const;

export const FIN = {
  titre: { avant: "Parlons de votre ", accent: "situation" },
  appui:
    "Parlez de votre situation avec une personne de l’équipe. L’échange est gratuit, en visio ou au téléphone.",
  expert: "Venez avec votre expert-comptable si vous le souhaitez.",
} as const;
