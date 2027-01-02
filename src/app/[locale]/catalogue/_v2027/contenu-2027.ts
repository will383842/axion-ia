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

const VISUELS = "/refonte/pages/catalogue";
export interface Dessin {
  src: string;
  largeur: number;
  hauteur: number;
  /** Texte alternatif : les mots du dessin, en une phrase. Vide pour le seul décor. */
  alt: string;
}
const dessin = (nom: string, largeur: number, hauteur: number, alt: string): Dessin => ({
  src: `${VISUELS}/${nom}.svg`,
  alt: t(alt),
  largeur,
  hauteur,
});
export const COUVERTURE = dessin(
  "couverture",
  960,
  636,
  "Votre entreprise vue en coupe : des équipes au travail, des tableaux « Marge », « Charges » et « Heures », des camions devant le bâtiment",
);

export const META = {
  titre: "Catalogue IA 2027 : audit, formations, automatisations",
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
  image: dessin(
    "secteurs",
    1200,
    750,
    "Une rue avec un chantier, une pharmacie, des commerces, un bâtiment public et un atelier : tous les secteurs",
  ),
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
  image: dessin(
    "journee",
    864,
    390,
    "Une loupe sur l’entreprise montre les charges, les heures et les achats, avec des repères en euros",
  ),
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
  plan: dessin(
    "plan",
    322,
    276,
    "« Votre plan » : trois actions numérotées de 1 à 3, avec le signe euro",
  ),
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
  image: dessin(
    "formations",
    770,
    412,
    "Des équipes devant un écran : un e-mail délicat, un rapport à résumer, une note à clarifier",
  ),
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
const NB_FICHES = GROUPES.reduce((n, g) => n + g.fiches.length, 0);

/** Dépliant sous la section Formations : un lien par fiche du code. */
export const LISTE_FORMATIONS = {
  resume: `Voir les ${NB_FICHES} formations`,
  groupes: GROUPES,
} as const;

export const AUTOMATISATIONS: Offre = {
  id: "automatisations",
  nom: "Automatisations",
  teinte: "brique",
  titre: { avant: t("L’IA prend les tâches répétitives. "), accent: "Vous", apres: " décidez." },
  sous: "Nous automatisons la tâche, et nous la faisons tourner.",
  image: dessin(
    "automatisations",
    812,
    334,
    "Planning, relance, facture et devis passent par l’IA, sortent prêts, et une personne appuie sur « Valider »",
  ),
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
  image: dessin(
    "audit",
    864,
    484,
    "Un meuble à tiroirs : accueil, ventes, achats, production, comptabilité, stocks. À côté, un plan chiffré en heures et en euros",
  ),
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
  image: dessin(
    "mise-en-place",
    850,
    478,
    "Messages, factures, planning et dossiers reliés à l’IA : la réponse client et le devis sont prêts à relire, puis à valider",
  ),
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
  image: dessin(
    "dirigeant",
    928,
    354,
    "Trois marches : 1, repérer ; 2, mettre en place ; 3, faire durer",
  ),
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
      image: dessin(
        "tresorerie",
        770,
        514,
        "Des colis « Livré », « Posé », « Réparé », « Monté », « Fini », et un coffre « Votre compte » resté vide",
      ),
      offre: { ancre: "automatisations", nom: "Automatisations" },
    }),
    cas({
      famille: "Chiffre d’affaires",
      phrase: { avant: "Vos ventes ", accent: "baissent." },
      texte:
        "L’objectif : une réponse à chaque demande, un signal quand un client commande moins. Vous validez.",
      image: dessin(
        "ventes",
        770,
        522,
        "Un tableau « Vos ventes » : les barres baissent, une flèche rouge descend",
      ),
      offre: { ancre: "automatisations", nom: "Automatisations" },
    }),
    cas({
      famille: "Marges",
      phrase: { avant: "Vous vendez plus. ", accent: "Vous gagnez moins." },
      texte:
        "Produit par produit, chantier par chantier : nous cherchons avec vous où part la marge.",
      image: dessin(
        "marges",
        770,
        530,
        "Le prix de vente en tranches : achats, sous-traitance, frais, remises, et une mince tranche « Votre marge »",
      ),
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
      image: dessin(
        "recrutement",
        770,
        522,
        "Six commandes « À livrer », deux personnes au travail et deux places vides avec un point d’interrogation",
      ),
      offre: { ancre: "formations", nom: "Formations IA" },
    }),
    cas({
      famille: "Organisation",
      phrase: { avant: "Tout passe par vous. ", accent: "Tout attend." },
      texte:
        "Nous cherchons ce qui peut être prêt avant d’arriver sur votre bureau. Vous gardez les choix qui engagent.",
      image: dessin(
        "organisation",
        770,
        522,
        "Une personne à un bureau « En attente » ; ses collègues demandent : le planning, le devis, l’achat, les congés",
      ),
      offre: { ancre: "coaching", nom: "Coaching IA" },
    }),
    cas({
      famille: "Productivité",
      phrase: { avant: "La même facture, ", accent: "saisie trois fois." },
      texte:
        "L’objectif : une information saisie une seule fois, et des équipes sur ce qui compte.",
      image: dessin(
        "productivite",
        770,
        522,
        "La même facture saisie trois fois : tableur, logiciel, comptabilité",
      ),
      offre: { ancre: "mise-en-place", nom: "Mise en place de l’IA" },
    }),
  ],
  mention: "Situations types, pas des paroles de clients.",
} as const;

export const TRAVAILLER_PLUS = {
  titre: { avant: "Travailler plus, sans gagner ", accent: "plus" },
  sous: t("Vous travaillez plus. Il ne vous reste pas plus."),
  image: dessin(
    "reste",
    980,
    376,
    "Des pièces en piles : « Ce qui rentre » et « Ce qui sort » sont hautes, « Ce qui reste » est très bas",
  ),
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
  image: dessin("questions", 770, 318, "" /* décor : aucun mot */),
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
