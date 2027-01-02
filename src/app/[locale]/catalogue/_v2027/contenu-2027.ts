/**
 * Textes de la page /fr/catalogue v2027, dans l'ordre du catalogue court v3 (validé le 01/01/2027, REFONTE-562) :
 * d'abord les offres (La Journée IA en premier), puis les situations. Aucun texte dans les composants.
 * Montants : jetons et sources du site seulement, jamais recopiés. Quand le catalogue et le code divergent sur le
 * remboursement, le code fait foi (`REGLE_REMBOURSEMENT`).
 */
import { getFormationsV2ByCategorie, getSeminairesV2 } from "@/content/formations/catalog-v2";
import {
  CONDITION_GARANTIE,
  DEDUCTION_JOURNEE_IA,
  GARANTIE_PHRASE,
  remplacerJetons,
} from "@/content/journee-ia-commun";
import {
  DESSINS_CATALOGUE as DESSINS,
  DOSSIER_DESSINS,
  srcJpegDessin,
  srcSvgDessin,
  type DessinCatalogue,
} from "@/content/catalogue-dessins";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import type { NomPictoTrait } from "@/components/pages-2027/socle/PictoTrait";

import { resoudre } from "../../_v2027/contenu-2027";
import { nomPublic } from "../../formations/_v2027/fiche-donnees";

/** Typographie française : espaces insécables avant la ponctuation double et dans les guillemets. */
const t = (texte: string): string =>
  resoudre(texte)
    .replace(/ ([:»])/g, "\u00a0$1")
    .replace(/ ([;?!])/g, "\u202f$1")
    .replace(/« /g, "«\u00a0");

export const DATE_MAJ_ISO = "2027-01-01";

export interface Dessin {
  /** SVG affiché par le navigateur. */
  src: string;
  /** JPEG de 1600 px (`<img src>`) : plan des images, données structurées, partage. Vide pour le décor. */
  jpeg: string;
  largeur: number;
  hauteur: number;
  /** Texte alternatif : les mots du dessin, en une phrase. Vide pour le seul décor. */
  alt: string;
}
const dessin = (d: DessinCatalogue): Dessin => ({
  src: srcSvgDessin(d),
  jpeg: srcJpegDessin(d),
  alt: d.alt,
  largeur: d.largeur,
  hauteur: d.hauteur,
});
/** Décor : aucun mot, aucune information. */
const DECOR: Dessin = {
  src: `${DOSSIER_DESSINS}/questions.svg`,
  jpeg: "",
  alt: "",
  largeur: 770,
  hauteur: 318,
};
export const COUVERTURE = dessin(DESSINS.couverture);
/** Seule légende écrite pour un dessin : ailleurs, le titre voisin dit déjà ce qu'il montre. */
export const LEGENDE_COUVERTURE = t("Votre entreprise vue en coupe : marge, charges et heures.");

export const META = {
  titre: "Catalogue IA 2027 : audit et formations | Axion-IA.com",
  description:
    "Le catalogue 2027 d'Axion-IA.com : La Journée IA, formations, automatisations, audit et mise en place de l'IA, puis votre situation. Partout en France.",
} as const;

export const HERO = {
  fil: "Catalogue",
  h1: { avant: t("Catalogue IA 2027 : ce que nous faisons "), accent: "pour vous" },
  ligne: t(SLOGAN_AXION_COURT),
  court: "Entreprises, associations, collectivités. Partout en France.",
} as const;

export type Teinte = "or" | "vert" | "brique" | "mocha" | "anis" | "prune";
export interface Entree {
  ancre: string;
  nom: string;
  texte: string;
  teinte?: Teinte;
}

export const SOMMAIRE = {
  titre: { avant: "Le sommaire, en deux ", accent: "parties" },
  intro: "Nos offres pour gagner plus. Chacune se prend seule, ou avec les autres.",
  butsTitre: "Nos buts avec vous",
  buts: [
    { picto: "courbe", texte: "Des marges plus hautes" },
    { picto: "cible", texte: "Plus de chiffre d’affaires" },
    { picto: "etincelle", texte: "Plus d’argent sur le compte" },
    { picto: "boucle", texte: "Plus de productivité" },
    { picto: "bouclier", texte: "Un budget tenu" },
  ] as ReadonlyArray<{ picto: NomPictoTrait; texte: string }>,
  suite: [
    { ancre: "pour-qui", nom: "Pour qui, et où" },
    { ancre: "comment", nom: "Comment ça se passe" },
    { ancre: "questions", nom: "Vos questions" },
    { ancre: "appel-final", nom: "Un premier échange gratuit" },
  ],
} as const;

/** Vers la page des affiches et flyers (posé seulement si elle est allumée). */
export const LIEN_AFFICHES = "Voir nos affiches et flyers";

export const PARTIE_UN = "Ce que nous faisons";
export const PARTIE_DEUX = "Selon votre situation";

export const ENTREES_OFFRES: ReadonlyArray<Entree> = [
  {
    ancre: "journee-ia",
    nom: "La Journée IA",
    texte: "Un audit le matin, vos équipes formées l’après-midi.",
    teinte: "or",
  },
  {
    ancre: "formations",
    nom: "Formations IA",
    texte: "Vos équipes apprennent sur leur travail de la semaine.",
    teinte: "vert",
  },
  {
    ancre: "automatisations",
    nom: "Automatisations",
    texte: t("Une tâche répétitive préparée par l’IA. Vous validez."),
    teinte: "brique",
  },
  {
    ancre: "audit",
    nom: "Audit IA approfondi",
    texte: "Un service, ou plusieurs, passés en revue et chiffrés.",
    teinte: "mocha",
  },
  {
    ancre: "mise-en-place",
    nom: "Mise en place de l’IA",
    texte: "L’IA branchée sur vos outils, vos équipes accompagnées.",
    teinte: "anis",
  },
  {
    ancre: "dirigeant",
    nom: "Aux côtés du dirigeant",
    texte: t("Vos chiffres, vos choix, la suite : nous avançons avec vous."),
    teinte: "prune",
  },
];

export const ENTREES_SITUATIONS: ReadonlyArray<Entree> = [
  {
    ancre: "argent",
    nom: "Quand l’argent manque",
    texte: "Trésorerie, chiffre d’affaires, marges",
  },
  {
    ancre: "travail",
    nom: "Quand le travail déborde",
    texte: "Recrutement, organisation, productivité",
  },
  {
    ancre: "travailler-plus",
    nom: "Vous travaillez plus. Il ne vous reste pas plus.",
    texte: "Marges, trésorerie, charges de personnel",
  },
];

export const PUBLICS = {
  titre: { avant: "Tous les secteurs, partout en ", accent: "France" },
  intro: "Votre métier, vos locaux, votre façon de travailler.",
  image: dessin(DESSINS.secteurs),
  liste: [
    [
      "Associations, fédérations",
      "Le dossier de subvention garde sa trame d’une année à l’autre. Vous ajoutez ce qui a changé.",
    ],
    [
      "Collectivités, administrations",
      "Des demandes suivies jusqu’à la réponse. Une charte d’usage de l’IA écrite avec vos agents.",
    ],
    [
      "Entreprises",
      "Bâtiment, santé, commerce, industrie, droit, restauration : nous partons de votre métier.",
    ],
  ].map(([nom, texte]) => ({ nom: nom!, texte: t(texte!) })),
} as const;

export interface Tuile {
  picto: NomPictoTrait;
  nom: string;
  texte: string;
}
export interface Offre {
  id: string;
  nom: string;
  teinte: Teinte;
  titre: { avant: string; accent: string; apres?: string };
  sous: string;
  image: Dessin;
  tuiles: ReadonlyArray<Tuile>;
  faits?: ReadonlyArray<string>;
  etapes?: ReadonlyArray<string>;
  note: string;
  lien: { href: string; libelle: string };
}
const tuiles = (liste: ReadonlyArray<readonly [NomPictoTrait, string, string]>): Tuile[] =>
  liste.map(([picto, nom, texte]) => ({ picto, nom: t(nom), texte: t(texte) }));

export const PAR_OU = { avant: "Par où commencer : ", libelle: "La Journée IA" } as const;

export const JOURNEE = {
  titre: { avant: "Trouvez où gagner plus, en une ", accent: "journée" },
  sous: t("Nous regardons toute votre entreprise. Puis nous formons vos équipes."),
  prix: t("{{PRIX}} la journée"),
  image: dessin(DESSINS.journee),
  moments: tuiles([
    [
      "oeil",
      "Le matin, l’audit",
      "Le point avec vous et vos responsables. Puis nous allons là où il y a le plus à gagner.",
    ],
    [
      "equipe",
      "L’après-midi, la formation",
      "Vos équipes apprennent à bien utiliser l’IA, même en partant de zéro.",
    ],
    [
      "boussole",
      "Le soir, le cap",
      "Vous savez où votre entreprise peut gagner plus, et par quoi commencer.",
    ],
  ]),
  lieu: "Dans vos locaux, partout en France. Déplacement compris, pour une personne seule ou pour plusieurs services.",
  recevez: "Ce que vous recevez",
  plan: dessin(DESSINS.plan),
  garantie: {
    seuil: t("Au moins {{SEUIL}} HT de gains identifiés par an."),
    sinon: "Sinon, la journée est remboursée intégralement.",
    phrase: GARANTIE_PHRASE,
    condition: CONDITION_GARANTIE,
    liens: [
      { href: "/fr/journee-ia#conditions", libelle: "Les conditions" },
      { href: "/fr/conditions-generales#article-47", libelle: "CGV, article 47" },
    ],
  },
  liste: tuiles([
    ["oeil", "Une vue d’ensemble", "Ce qui freine, ce qui coûte, ce qui peut rapporter plus."],
    ["equipe", "L’équipe formée", "Jusqu’à 15 personnes, une attestation par personne."],
    ["cible", "Votre plan pour gagner plus", "Chiffré en euros, sur 90 jours."],
    ["etincelle", "Le Bras droit IA", "Votre assistant intelligent, dès la fin de La Journée IA."],
    ["livre", "Le kit règles d’usage de l’IA", "Des règles écrites, communes à toute l’équipe."],
    ["drapeau", "Votre entreprise présentée", "Sur Axion-IA.com, avec un lien vers votre site."],
  ]),
  deduction: remplacerJetons(DEDUCTION_JOURNEE_IA),
  mentions: t(
    "Ventes possibles : présentées à part, elles ne comptent pas dans les gains. Présentation de l’entreprise : avec votre accord écrit.",
  ),
  lien: { href: "/fr/journee-ia", libelle: "Voir La Journée IA" },
} as const;

export const FORMATIONS: Offre = {
  id: "formations",
  nom: "Formations IA",
  teinte: "vert",
  titre: { avant: "Vos équipes apprennent en ", accent: "faisant" },
  sous: t("Sur leur travail de la semaine, pas sur un exemple d’école."),
  image: dessin(DESSINS.formations),
  tuiles: tuiles([
    ["equipe", "Pour tous les services", "Bien commencer, puis aller plus loin."],
    ["stylo", "Par métier", "Commerciaux, finance, achats, production."],
    ["boussole", "Par secteur", "Santé, bâtiment, commerce, industrie."],
  ]),
  faits: ["De 2 à 15 personnes", "Dans vos locaux, ou à distance", "Une attestation par personne"],
  note: "Sur devis, après un échange.",
  lien: { href: "/fr/formations", libelle: "La liste de nos formations" },
};

/** Pas de tiret long sur la page : remplacé à l'affichage seulement. */
const fiche = (f: Parameters<typeof nomPublic>[0]) => ({
  href: `/fr/formations/${f.slugFr}`,
  nom: t(nomPublic(f).replace(/ — /g, " : ")),
});
const GROUPES = [
  { nom: "Pour tous", fiches: getFormationsV2ByCategorie("generale").map(fiche) },
  { nom: "Par métier", fiches: getFormationsV2ByCategorie("metier").map(fiche) },
  { nom: "Par secteur", fiches: getFormationsV2ByCategorie("secteur").map(fiche) },
  { nom: "Séminaire", fiches: getSeminairesV2().map(fiche) },
];

/** Dépliant sous la section Formations : un lien par fiche du code. */
export const LISTE_FORMATIONS = {
  // Sans nombre : le dépliant compte aussi le séminaire, /formations non.
  resume: "Voir la liste des formations",
  groupes: GROUPES,
} as const;

export const AUTOMATISATIONS: Offre = {
  id: "automatisations",
  nom: "Automatisations",
  teinte: "brique",
  titre: { avant: t("L’IA prend les tâches répétitives. "), accent: "Vous", apres: " décidez." },
  sous: "Nous automatisons la tâche, et nous la faisons tourner.",
  image: dessin(DESSINS.automatisations),
  tuiles: tuiles([
    ["courrier", "Service client", "Une réponse, jour et nuit."],
    ["courbe", "Ventes", "Des devis qui partent à l’heure."],
    ["porteVoix", "Marketing", "Des publications prêtes à relire."],
    ["stylo", "Administratif", "Moins de données recopiées à la main."],
    ["equipe", "Ressources humaines", "Des arrivées préparées."],
    ["oeil", "Données", "Votre activité d’un coup d’œil."],
    ["calendrier", "Métier", "Des plannings bâtis sur l’activité."],
    ["recherche", "En interne", "La bonne consigne, vite trouvée."],
  ]),
  note: t("Sur devis, après un échange. Une automatisation se prend seule."),
  lien: { href: "/fr/implementation/par-fonction", libelle: "Les automatisations par fonction" },
};

export const AUDIT: Offre = {
  id: "audit",
  nom: "Audit IA approfondi",
  teinte: "mocha",
  titre: { avant: "Décidez où investir, chiffres en ", accent: "main" },
  sous: "Votre entreprise passée en revue, service par service.",
  image: dessin(DESSINS.audit),
  tuiles: tuiles([
    [
      "cible",
      "Un service",
      "L’audit ciblé. Les tâches sont classées, puis chiffrées en heures et en euros.",
    ],
    [
      "equipe",
      "Plusieurs services",
      "L’audit stratégique. Un classement commun, une feuille de route pour la direction.",
    ],
  ]),
  etapes: ["Un échange", "Un devis écrit", "L’audit, puis votre plan écrit"],
  note: t(
    "Sur devis, après un échange. Sur site ou à distance. Vos données sont traitées dans le respect du RGPD.",
  ),
  lien: { href: "/fr/audit", libelle: "Voir l’audit IA approfondi" },
};

export const MISE_EN_PLACE: Offre = {
  id: "mise-en-place",
  nom: "Mise en place de l’IA",
  teinte: "anis",
  titre: { avant: t("L’IA branchée sur "), accent: "vos", apres: " outils." },
  sous: "Nous l’installons dans ce que vous utilisez déjà, et nous accompagnons vos équipes.",
  image: dessin(DESSINS.miseEnPlace),
  tuiles: tuiles([
    ["recherche", "Classer", "Vos tâches, des plus utiles aux moins utiles."],
    ["stylo", "Écrire", "Ce qui sera installé, noir sur blanc."],
    ["boucle", "Brancher", "L’IA, sur vos outils actuels."],
    ["equipe", "Accompagner", "Vos équipes, sur leurs premières tâches."],
  ]),
  note: t(
    "Sur devis, après un échange. L’IA propose, vous validez, tout est noté. Le calendrier se fixe avec vous.",
  ),
  lien: { href: "/fr/implementation", libelle: "Voir la mise en place" },
};

export const OFFRES_COMMUNES = [FORMATIONS, AUTOMATISATIONS, AUDIT, MISE_EN_PLACE] as const;

export const DIRIGEANT = {
  id: "dirigeant",
  nom: "Aux côtés du dirigeant",
  titre: { avant: "Nous accompagnons la transformation de votre ", accent: "entreprise" },
  sous: t("L’objectif : de meilleures marges, plus d’argent sur le compte."),
  image: dessin(DESSINS.dirigeant),
  temps: [
    {
      nom: "Repérer",
      texte: "Ce qui freine, ce qui coûte, ce qui peut rapporter plus.",
      liens: [
        { ancre: "journee-ia", nom: "La Journée IA" },
        { ancre: "audit", nom: "Audit IA approfondi" },
      ],
    },
    {
      nom: "Mettre en place",
      texte: "Dans vos outils, avec vos équipes.",
      liens: [
        { ancre: "mise-en-place", nom: "Mise en place de l’IA" },
        { ancre: "automatisations", nom: "Automatisations" },
        { ancre: "formations", nom: "Formations IA" },
      ],
    },
    {
      nom: "Faire durer",
      texte: "Vous décidez quoi continuer, quoi ajuster, quoi arrêter.",
      liens: [{ ancre: "coaching", nom: "Coaching IA" }],
    },
  ],
  coaching: {
    nom: "Le Coaching IA",
    surtitre: "Pour vous, dirigeant",
    texte:
      "Nous accompagnons le dirigeant, pas seulement ses outils. Nous travaillons sur vos dossiers, à deux, à votre rythme.",
    prix: "Sur devis, après un échange.",
    lien: { href: "/fr/un-a-un", libelle: "Voir le Coaching IA" },
  },
  brasDroit: {
    nom: "Le Bras droit IA",
    texte: "Votre assistant intelligent, à votre disposition dès la fin de La Journée IA.",
  },
} as const;

export interface Cas {
  famille: string;
  phrase: { avant: string; accent: string };
  texte: string;
  image: Dessin;
  offre: { ancre: string; nom: string };
}
const cas = (c: Cas): Cas => ({
  ...c,
  phrase: { avant: t(c.phrase.avant), accent: t(c.phrase.accent) },
  texte: t(c.texte),
});

export const ARGENT = {
  titre: { avant: "Quand l’argent ", accent: "manque" },
  sous: "Chaque situation mène à l’offre qui y répond.",
  cas: [
    cas({
      famille: "Trésorerie",
      phrase: { avant: "Du travail. ", accent: "Pas d’argent sur le compte." },
      texte:
        "L’objectif : facturer dès que c’est terminé, suivre ce qui n’est pas payé. Vous validez.",
      image: dessin(DESSINS.tresorerie),
      offre: { ancre: "automatisations", nom: "Automatisations" },
    }),
    cas({
      famille: "Chiffre d’affaires",
      phrase: { avant: "Vos ventes ", accent: "baissent." },
      texte:
        "L’objectif : une réponse à chaque demande, un signal quand un client commande moins. Vous validez.",
      image: dessin(DESSINS.ventes),
      offre: { ancre: "automatisations", nom: "Automatisations" },
    }),
    cas({
      famille: "Marges",
      phrase: { avant: "Vous vendez plus. ", accent: "Vous gagnez moins." },
      texte:
        "Produit par produit, chantier par chantier : nous cherchons avec vous où part la marge.",
      image: dessin(DESSINS.marges),
      offre: { ancre: "journee-ia", nom: "La Journée IA" },
    }),
  ],
  dettes: t(
    "Des dettes que vous ne pouvez plus payer ? Voyez tout de suite votre expert-comptable, un avocat ou le tribunal.",
  ),
  tendue: {
    avant: t("Trésorerie tendue ? "),
    lien: { href: "/fr/appel", libelle: "Commencez par l’échange gratuit." },
  },
  charges: {
    avant: t("Entreprises : les charges de personnel pèsent trop lourd ? "),
    lien: { ancre: "travailler-plus", nom: "Lisez « Vous travaillez plus »." },
  },
} as const;

export const TRAVAIL = {
  titre: { avant: "Quand le travail ", accent: "déborde" },
  cas: [
    cas({
      famille: "Recrutement",
      phrase: { avant: "Des commandes. ", accent: "Pas assez de bras." },
      texte: "L’objectif : plus de chiffre d’affaires sans embaucher au même rythme.",
      image: dessin(DESSINS.recrutement),
      offre: { ancre: "formations", nom: "Formations IA" },
    }),
    cas({
      famille: "Organisation",
      phrase: { avant: "Tout passe par vous. ", accent: "Tout attend." },
      texte:
        "Nous cherchons ce qui peut être prêt avant d’arriver sur votre bureau. Vous gardez les choix qui engagent.",
      image: dessin(DESSINS.organisation),
      offre: { ancre: "coaching", nom: "Coaching IA" },
    }),
    cas({
      famille: "Productivité",
      phrase: { avant: "La même facture, ", accent: "saisie trois fois." },
      texte:
        "L’objectif : une information saisie une seule fois, et des équipes sur ce qui compte.",
      image: dessin(DESSINS.productivite),
      offre: { ancre: "mise-en-place", nom: "Mise en place de l’IA" },
    }),
  ],
  mention: "Situations types, pas des paroles de clients.",
} as const;

export const TRAVAILLER_PLUS = {
  titre: { avant: "Travailler plus, sans gagner ", accent: "plus" },
  sous: t("Vous travaillez plus. Il ne vous reste pas plus."),
  image: dessin(DESSINS.reste),
  regarde: "Nous regardons vos chiffres avec vous",
  lignes: tuiles([
    ["courbe", "Marges", "Ce qui reste sur chaque vente, une fois tout payé."],
    ["cible", "Trésorerie", "Ce qui est fait et pas facturé. Ce qui est facturé et pas payé."],
    [
      "equipe",
      "Charges de personnel",
      "En entreprise : l’intérim, les heures en plus, le travail refait.",
    ],
    ["courrier", "Chiffre d’affaires", "Les demandes sans réponse, les clients qui s’éloignent."],
    ["boucle", "Productivité", "Ce qui attend, ce qui se refait, ce qui se saisit deux fois."],
  ]),
  rappel: t(
    "Votre expert-comptable garde son rôle : nous changeons le travail derrière les chiffres. L’organisation de votre équipe reste votre décision. Si votre entreprise a un comité social et économique, c’est à vous de l’informer et de le consulter quand la loi le prévoit, avant la mise en place ; nous vous le rappelons par écrit dans la proposition.",
  ),
  offre: { ancre: "dirigeant", nom: "Aux côtés du dirigeant" },
} as const;

export const COMMENT = {
  titre: { avant: "Comment ça se ", accent: "passe" },
  sous: "Quatre étapes. Vous décidez à chacune.",
  etapes: [
    ["Un premier échange gratuit", "Votre situation, avec une personne de l’équipe."],
    ["Un devis écrit", "Adapté à votre entreprise et à votre projet."],
    ["Votre oui", "Rien avant votre accord."],
    ["Nous réalisons avec vous", "Avec vos équipes, comme prévu au devis."],
  ].map(([nom, texte]) => ({ nom: nom!, texte: t(texte!) })),
  garanties: tuiles([
    ["stylo", "Tout est écrit", "Le devis dit ce que nous faisons, et à quel prix."],
    [
      "bouclier",
      "Vos données",
      "Ce que l’on confie à l’IA, et ce que l’on ne lui confie jamais, s’écrit avec vous.",
    ],
    ["coche", "Vous validez", "L’IA prépare, une personne décide."],
  ]),
} as const;

export const QUESTIONS = {
  titre: { avant: "Vos questions, nos réponses ", accent: "franches" },
  image: DECOR,
  liste: [
    [
      "Trop petits pour ça ?",
      "Non. Quand vous êtes seul, une heure reprise peut être une heure vendue. À plusieurs, toute l’équipe peut s’en servir.",
    ],
    [
      "Et si je n’ai pas le temps ?",
      "La Journée IA tient en une journée. Aucune connaissance de l’IA n’est demandée.",
    ],
    [
      "Que deviennent nos équipes ?",
      "L’organisation reste votre décision. Notre objectif : plus d’activité avec la même équipe.",
    ],
    [
      "Et si l’IA se trompe ?",
      "Cela arrive. C’est pour cela qu’elle prépare, et qu’une personne valide.",
    ],
    ["Et notre expert-comptable ?", "Il garde son rôle. Nous travaillons volontiers avec lui."],
    [
      "Combien cela coûte ?",
      "La Journée IA : {{PRIX}}, dans vos locaux, partout en France. Les autres offres : sur devis, après un échange.",
    ],
  ].map(([q, r]) => ({ q: t(q!), r: t(r!) })),
} as const;

export const FIN = {
  titre: { avant: "Parlons de votre ", accent: "situation" },
  appui: "Un premier échange gratuit. Une personne de l’équipe vous répond.",
} as const;

/** Les pages du site qu'ouvrent les offres (liste des données structurées). */
export const PAGES_OFFRES = [
  { nom: "La Journée IA", href: JOURNEE.lien.href },
  { nom: "Formations IA", href: FORMATIONS.lien.href },
  { nom: "Automatisations", href: AUTOMATISATIONS.lien.href },
  { nom: "Audit IA approfondi", href: AUDIT.lien.href },
  { nom: "Mise en place de l’IA", href: MISE_EN_PLACE.lien.href },
  { nom: "Coaching IA", href: DIRIGEANT.coaching.lien.href },
] as const;

const phrase = (x: { avant: string; accent: string; apres?: string }) =>
  `${x.avant}${x.accent}${x.apres ?? ""}`;

/** Chaque dessin porteur d'information, avec le texte VISIBLE à côté de lui (légende des données structurées). */
export const DESSINS_LEGENDES: ReadonlyArray<{
  d: DessinCatalogue;
  legende: string;
  principale?: boolean;
}> = [
  { d: DESSINS.couverture, legende: LEGENDE_COUVERTURE, principale: true },
  { d: DESSINS.secteurs, legende: phrase(PUBLICS.titre) },
  { d: DESSINS.journee, legende: phrase(JOURNEE.titre) },
  { d: DESSINS.plan, legende: JOURNEE.liste[2]!.nom },
  { d: DESSINS.formations, legende: phrase(FORMATIONS.titre) },
  { d: DESSINS.automatisations, legende: phrase(AUTOMATISATIONS.titre) },
  { d: DESSINS.audit, legende: phrase(AUDIT.titre) },
  { d: DESSINS.miseEnPlace, legende: phrase(MISE_EN_PLACE.titre) },
  { d: DESSINS.dirigeant, legende: phrase(DIRIGEANT.titre) },
  { d: DESSINS.tresorerie, legende: phrase(ARGENT.cas[0]!.phrase) },
  { d: DESSINS.ventes, legende: phrase(ARGENT.cas[1]!.phrase) },
  { d: DESSINS.marges, legende: phrase(ARGENT.cas[2]!.phrase) },
  { d: DESSINS.recrutement, legende: phrase(TRAVAIL.cas[0]!.phrase) },
  { d: DESSINS.organisation, legende: phrase(TRAVAIL.cas[1]!.phrase) },
  { d: DESSINS.productivite, legende: phrase(TRAVAIL.cas[2]!.phrase) },
  { d: DESSINS.reste, legende: phrase(TRAVAILLER_PLUS.titre) },
];
