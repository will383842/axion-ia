/**
 * La Journée IA, version 2027 : TOUT le texte du nouveau corps, en un seul endroit.
 *
 * Source : maquette `17-journee-ia/fusion/maquette-journee-ia.html` + `FICHE-SEO.md` (dépôt des plans).
 * Ce fichier ne lit PAS l'ancien `../contenu.ts`. Les faits (prix, seuil, délais, règle de remboursement, déduction,
 * premier contact) sont LUS dans `src/content` et jamais retapés :
 *   · prix, TTC            → `pricing.ts` (`JOURNEE_IA_TIER`, `formatTierPrice`) et `journee-ia-commun.ts` ;
 *   · règle, condition     → `REGLE_REMBOURSEMENT`, `CONDITION_GARANTIE` ;
 *   · délais               → `DELAI_*` ; déduction → `DEDUCTION_JOURNEE_IA` ;
 *   · premier échange      → `PREMIER_CONTACT` (`offre.ts`), jamais une durée ni « Diagnostic IA ».
 *
 * Interdits propres (registre du 16/12) : aucune heure du déroulé ; pas de trio en série ; aucune fonction prêtée au
 * Bras droit IA ; un spécialiste de l'équipe, jamais le fondateur ; rien sur l'étranger ni l'outre-mer.
 */
import {
  CONDITION_GARANTIE,
  DEDUCTION_JOURNEE_IA,
  DELAI_DEDUCTION_JOURS,
  DELAI_DEMANDE_REMBOURSEMENT_JOURS,
  DELAI_REPONSE_REMBOURSEMENT_JOURS,
  EXEMPLE_TYPE,
  MAJORATION_PLANCHER_COUT_HORAIRE_PCT,
  REGLE_REMBOURSEMENT,
  SEUIL_DEVIS_DEDUCTION_EUR,
  SEUIL_REMBOURSEMENT_EUR,
  prixJourneeTtcEur,
  remplacerJetons,
} from "@/content/journee-ia-commun";
import { PREMIER_CONTACT } from "@/content/offre";
import { JOURNEE_IA_TIER, formatAmount, formatTierPrice } from "@/content/pricing";

/** Nombre maximal de personnes formées (art. 47.1 (b) des CGV : valeur par défaut du devis). */
export const PERSONNES_MAX = 15;

/** Exemple chiffré (fictif, annoncé comme tel) : heures identifiées par semaine, tous postes réunis. */
const HEURES_EXEMPLE_SEMAINE = 10;

const eur = (n: number): string => formatAmount(n, "fr", { compact: true });

/** « 1 490 € HT », lu dans `pricing.ts`. */
export const PRIX_HT: string = formatTierPrice(JOURNEE_IA_TIER, "fr");
/** « 10 000 € » (sans « HT » : la phrase l'ajoute). */
export const SEUIL_EUR: string = eur(SEUIL_REMBOURSEMENT_EUR);
/** « 10 000 € HT ». */
export const SEUIL_HT = `${SEUIL_EUR} HT`;
/** « 1 788 € TTC », calculé. */
export const PRIX_TTC = `${eur(prixJourneeTtcEur())} TTC`;

/** « Moins de 100 € HT par personne formée » : arrondi à la dizaine STRICTEMENT supérieure, calculé. */
function plafondParPersonne(): string {
  const prix = JOURNEE_IA_TIER.priceFlat ?? 0;
  const dizaine = (Math.floor(prix / PERSONNES_MAX / 10) + 1) * 10;
  return `Moins de ${eur(dizaine)} HT par personne formée, pour un groupe de ${PERSONNES_MAX}.`;
}

/** La micro-ligne du premier échange (source : `PREMIER_CONTACT`), première lettre en capitale. */
export const PREMIER_ECHANGE = `${PREMIER_CONTACT.charAt(0).toUpperCase()}${PREMIER_CONTACT.slice(1)}.`;
/** La même micro-ligne, écrite comme la maquette : « … gratuit et sans engagement ». */
export const PREMIER_ECHANGE_ET = PREMIER_ECHANGE.replace(
  ", sans engagement",
  " et sans engagement",
);

export const CLE_PAGE = "journee-ia" as const;
export const CHEMIN = "/journee-ia";

// ── Métadonnées (FICHE-SEO, tour 6) ─────────────────────────────────────────────────────────────────────────────────

/** Partie propre du titre : le gabarit du site ajoute « · Axion-IA.com ». */
export const TITRE_META = "Journée IA : audit et formation en entreprise";

export const DESCRIPTION_META = `Journée IA dans votre entreprise : audit puis formation des équipes. ${PRIX_HT}, remboursée si moins de ${SEUIL_HT} de gains identifiés par an (CGV 47.10).`;

export const OG_IMAGE_ALT = `Journée IA d’Axion-IA.com : ${PRIX_HT}, au moins ${SEUIL_HT} de gains identifiés par an, sinon la journée est remboursée sous conditions.`;

/** Date de dernière mise à jour éditoriale de ce corps (visible, `dateModified`). */
export const DATE_MAJ_ISO = "2026-12-30";
export const DATE_MAJ_LISIBLE = "30 décembre 2026";

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Journée IA", href: CHEMIN },
] as const;

// ── Premier écran : titre, illustration, bouton, quatre cartes, En bref ────────────────────────────────────────────

export const H1 = {
  /** Surtitre, dans le `h1`, au-dessus du titre. */
  pre: "La Journée IA, dans votre entreprise",
  avant: "En une journée, trouvez où ",
  accent: "gagner plus",
  apres: " et mettez vos équipes à l’IA.",
} as const;

/** Phrase du règlement européen (validée le 29/12) : bloc formation et question fréquente ; ni titre ni métadonnées. */
export const PHRASE_AI_ACT =
  "Cette formation s’inscrit dans l’article 4 du règlement européen sur l’IA (AI Act).";

/** La phrase courte du premier écran. */
export const PHRASE_HERO =
  "Le matin, l’audit de votre entreprise. L’après-midi, la formation de vos équipes.";

/** La grande illustration du premier écran : texte alternatif et les deux étiquettes. */
export const ILLUSTRATION = {
  alt: `Le matin, l’audit : deux personnes examinent le tableau des outils dans votre atelier. L’après-midi, la formation : jusqu’à ${PERSONNES_MAX} personnes à une table, chacune avec son ordinateur et sa cocarde d’attestation.`,
  matin: "Le matin, l’audit",
  apresMidi: "L’après-midi, la formation",
} as const;

/** Une seule phrase, lue à voix haute et par les robots (`speakable` : `[data-en-bref]`). Ne répète pas la promesse. */
export const EN_BREF = `La Journée IA, c’est Axion-IA.com dans vos locaux, partout en France, pour les entreprises, associations, collectivités et administrations : audit le matin, équipes formées l’après-midi. Elle coûte ${PRIX_HT} et son remboursement, sur demande écrite, est prévu sous conditions (CGV art. 47.10).`;

export const PRIX_HERO = {
  petit: "la journée, dans vos locaux",
} as const;

/** Les quatre cartes sous le premier écran. La première porte la seule promesse chiffrée de la page. */
export const PILIERS = [
  {
    id: "p1",
    icone: "j-euro",
    gros: SEUIL_EUR,
    court: "HT de gains identifiés par an au moins, sinon remboursée",
    long: null,
    conditions: true,
  },
  {
    id: "p2",
    icone: "j-equipe",
    gros: `Jusqu’à ${PERSONNES_MAX}`,
    court: "personnes formées, attestation",
    long: " par personne",
    conditions: false,
  },
  {
    id: "p3",
    icone: "j-briques",
    gros: "Le Bras droit IA",
    court: "votre assistant intelligent",
    long: ", pour gagner des heures chaque semaine",
    conditions: false,
  },
  {
    id: "p4",
    icone: "j-bouclier",
    gros: "Règles d’usage de l’IA",
    court: "incluses",
    long: " : des règles écrites, communes à toute l’équipe",
    conditions: false,
  },
] as const;

// ── Ce que nous regardons ───────────────────────────────────────────────────────────────────────────────────────────

export const REGARD = {
  titre: { avant: "Une vue d’ensemble, ", accent: "puis l’essentiel" },
  chapeau:
    "Nous prenons la vue d’ensemble de votre entreprise, puis nous allons là où elle peut gagner le plus : ce qui la freine, ce qui lui coûte, ce qui peut lui rapporter plus.",
  lignes: [
    {
      icone: "j-heures",
      fort: "Ce qui la freine\u00a0:",
      detail: "le travail refait, les attentes, ce qui repose sur une seule personne.",
    },
    {
      icone: "j-euro",
      fort: "Ce qui lui coûte\u00a0:",
      detail: "les heures, les dépenses, les erreurs et les retards.",
    },
    {
      icone: "j-rapport",
      fort: "Ce qui peut lui rapporter plus\u00a0:",
      detail: "servir plus de clients avec la même équipe, mieux facturer, mieux suivre.",
    },
  ],
  plusieursSites:
    "Vous avez plusieurs sites ou de nombreux services\u00a0? Nous fixons avec vous, avant la journée, ceux que nous regardons en premier.",
  alt: "Votre entreprise en coupe : chiffre d’affaires, marge, charges, heures, accueil, atelier et stock.",
  note: `Les ventes possibles vous sont présentées à part : elles ne comptent pas dans les ${SEUIL_EUR}.`,
} as const;

// ── De l’artisan à la collectivité : la scène, un titre, une phrase ─────────────────────────────────────────────────

export const POUR_QUI = {
  titre: { avant: "Que vous soyez seul ou que vous dirigiez ", accent: "plusieurs services" },
  alt: "Six structures côte à côte, de la boutique d’artisan aux immeubles de bureaux.",
  suite:
    "Et après la journée : formations, automatisations, accompagnement du dirigeant, sites et outils sur mesure. Vous choisissez la suite, nous pouvons la réaliser avec vous.",
} as const;

// ── Ce qui vous reste, puis le prix ─────────────────────────────────────────────────────────────────────────────────

export const RECEVEZ = {
  titre: { avant: "Ce qui vous ", accent: "reste" },
  cartes: [
    { image: "gain-euro", texte: "Votre plan pour gagner plus, chiffré en euros" },
    { image: "gain-formation", texte: "Vos équipes formées" },
    {
      image: "gain-bras-droit",
      texte:
        "Le Bras droit IA, votre assistant intelligent, pour vous faire gagner des heures chaque semaine",
    },
    { image: "gain-kit", texte: "Vos règles d’usage de l’IA, écrites" },
  ],
  lignes: [
    {
      icone: "j-vitrine",
      fort: "Votre entreprise sur Axion-IA.com, avec votre accord écrit.",
      detail: null,
    },
    {
      icone: "j-retour",
      fort: `${PRIX_HT} déduits de la suite.`,
      detail: `Si vous nous confiez une automatisation ou une intégration d’au moins ${eur(SEUIL_DEVIS_DEDUCTION_EUR)} HT dans les ${DELAI_DEDUCTION_JOURS} jours (pas les formations ni les audits).`,
      conditions: "**",
    },
  ],
  toutCela: { debut: "Tout cela, pour", prix: PRIX_HT },
  parPersonne: plafondParPersonne(),
  perimetre: "Les autres prestations sont sur devis.",
  gratuit: PREMIER_ECHANGE_ET,
  note: {
    lien: "Conditions de remboursement et de la suite",
    suite: ` · devis de mise en place recommandée dans votre rapport, sur la mise en service seulement, une seule fois ; ni les formations ni les audits ; pas si la journée est remboursée.`,
  },
} as const;

// ── Déroulé : du premier appel au rapport ───────────────────────────────────────────────────────────────────────────

export const DEROULE = {
  titre: { avant: "Journée IA : du premier appel au ", accent: "rapport" },
  temps: [
    { id: "matin", libelle: "Matin" },
    { id: "aprem", libelle: "Après-midi" },
    { id: "soir", libelle: "Soir" },
    { id: "rapport", libelle: "Après" },
  ],
  chapitres: [
    {
      id: "matin",
      scene: "scene-matin",
      alt: "Deux personnes devant un grand panneau d’outils : l’audit de la journée, chez le client.",
      titre: "Le matin, l’audit.",
      inverse: false,
      accroche: "Vous travaillez plus. Il ne vous reste pas plus.",
      texte:
        "Nous faisons le point avec vous et vos responsables de service, puis nous allons voir là où il y a le plus à gagner. Et vos comptes, si vous le voulez.",
      exemple: {
        alt: "Exemple, pas le vôtre : trois tâches classées par priorité, la veille réglementaire, les factures fournisseurs et le planning des équipes.",
      },
    },
    {
      id: "aprem",
      scene: "scene-apres-midi",
      alt: "Quinze personnes assises à une grande table, chacune avec son ordinateur et sa cocarde d’attestation.",
      titre: "L’après-midi, la formation.",
      inverse: true,
      geant: { avant: "jusqu’à", nombre: String(PERSONNES_MAX), apres: "personnes" },
      accroche: "Vous voulez vous mettre à l’IA, sans savoir par où commencer.",
      texte: `Nous formons vos équipes à bien utiliser l’IA, jusqu’à ${PERSONNES_MAX} personnes, même si elles partent de zéro. Une attestation par personne, et vos règles d’usage écrites.`,
      reglement: PHRASE_AI_ACT,
      lien: { href: "/fr/formations", libelle: "Les formations IA en entreprise" },
    },
    {
      id: "soir",
      scene: "scene-soir",
      alt: "Le point du soir : un tableau de priorités classées, la ville au coucher du soleil derrière la fenêtre.",
      titre: "Le soir, vos priorités.",
      inverse: false,
      texte: "Vous savez où votre entreprise peut gagner plus, et par quoi commencer.",
    },
    {
      id: "rapport",
      scene: "scene-apres",
      alt: "Un tableau de barres en hausse au mur, et la feuille du rapport sur le bureau.",
      titre: "Ensuite, votre rapport.",
      inverse: true,
      geant: { avant: "", nombre: "90", apres: "jours : votre plan d’action" },
      texte: "Vous recevez votre plan pour gagner plus, chiffré en euros, sur 90 jours.",
    },
  ],
} as const;

// ── Avant de signer, rien à perdre ──────────────────────────────────────────────────────────────────────────────────

export const AVANT = {
  titre: { avant: "Avant de signer, vous gardez ", accent: "la main" },
  sceneAlt:
    "Un artisan prend un appel dans son atelier à l’aube, sa camionnette garée devant le local à l’enseigne « Atelier ».",
  etapes: [
    { libelle: "Échange gratuit", icone: "j-echange" },
    { libelle: "Devis écrit", icone: "j-devis" },
    { libelle: "Vous signez", icone: null },
    { libelle: "Votre rapport", icone: "j-rapport" },
  ],
  bas: {
    etiquette: `Moins de ${SEUIL_HT} de gains identifiés par an`,
    texte: "Journée remboursée, sur demande écrite.",
  },
  haut: {
    etiquette: `${SEUIL_HT} de gains identifiés par an ou plus`,
    texte: `Vous nous confiez une automatisation ou une intégration dans les ${DELAI_DEDUCTION_JOURS} jours ? Vos ${PRIX_HT} sont déduits.`,
  },
} as const;

/** Exemple chiffré de la méthode de calcul : fictif, annoncé comme tel, calculé. */
function exempleCalcul(): string {
  const gain =
    HEURES_EXEMPLE_SEMAINE * EXEMPLE_TYPE.semainesTravaillees * EXEMPLE_TYPE.tauxHoraireEur;
  return `Exemple, pas le vôtre. Chiffres fictifs : ${HEURES_EXEMPLE_SEMAINE} h identifiées par semaine au total × ${EXEMPLE_TYPE.semainesTravaillees} semaines × ${EXEMPLE_TYPE.tauxHoraireEur} €/h = ${eur(gain)} HT par an, avant déduction des abonnements. Les vôtres sont dans votre rapport, tâche par tâche, abonnements déduits.`;
}

export const CONDITIONS = {
  resume: "Conditions",
  paragraphes: [
    `Dans votre rapport, nous chiffrons ce que votre entreprise peut gagner sur une année pleine en appliquant le plan : pour chaque tâche retenue, les heures gagnées par semaine × ${EXEMPLE_TYPE.semainesTravaillees} semaines × le coût horaire charges comprises que vous nous indiquez, les dépenses évitées, et les erreurs, retards et pénalités évités. Ce coût n’est jamais retenu en dessous du salaire minimum horaire brut majoré de ${MAJORATION_PLANCHER_COUT_HORAIRE_PCT} %, sauf pour les heures de bénévoles d’une association, comptées au coût que vous déclarez. Nous retirons seulement le coût des abonnements et licences des outils nécessaires.`,
    exempleCalcul(),
  ],
  simulateur: { href: "/fr/roi", libelle: "Calculez vos gains avec le simulateur" },
  regle: REGLE_REMBOURSEMENT.phrase,
  condition: CONDITION_GARANTIE,
  etoile: `* Gains chiffrés dans votre rapport, non encaissés. Demande écrite dans les ${DELAI_DEMANDE_REMBOURSEMENT_JOURS} jours suivant la remise du rapport ; sans réponse de notre part sous ${DELAI_REPONSE_REMBOURSEMENT_JOURS} jours, votre demande de remboursement est acceptée ; une seule fois par entreprise et par groupe.`,
  deduction: `** ${remplacerJetons(DEDUCTION_JOURNEE_IA)}`,
  liens: [
    {
      href: "/fr/conditions-generales#article-47",
      libelle: "Conditions générales de vente, articles 47.7 et 47.10",
    },
    { href: "/fr/tarifs", libelle: "Les tarifs d’Axion-IA.com" },
  ],
} as const;

// ── Le Bras droit IA : la phrase validée, aucune fonction ───────────────────────────────────────────────────────────

export const BRAS_DROIT = {
  titre: { avant: "Le Bras droit IA, votre assistant ", accent: "intelligent" },
  appui: "Pour vous faire gagner des heures chaque semaine.",
  alt: "Un espace de travail auquel s’ajoutent des briques, au fil du temps.",
  evolutif:
    "Une base mise à disposition de tous nos clients : de nouveaux outils s’y ajoutent au fil du temps.",
  lien: { href: "/fr#bras-droit", libelle: "Voir le Bras droit IA" },
} as const;

// ── Qui vient dans votre entreprise (la carte est celle du site : membres publiés seulement) ────────────────────────────────────

export const QUI_VIENT = {
  titre: { avant: "Qui vient dans votre ", accent: "entreprise" },
  phrase: "Un spécialiste de l’équipe Axion-IA.com. Dans vos locaux, partout en France.",
  lien: { href: "/fr/equipe#eq-carte", libelle: "Voir l’équipe d’Axion-IA.com" },
} as const;

// ── Questions fréquentes (texte visible = FAQPage) ──────────────────────────────────────────────────────────────────

export interface QuestionJournee {
  q: string;
  /** Texte brut de la réponse (JSON-LD) ; `liens` = fragments transformés en liens à l'affichage. */
  r: string;
  liens?: ReadonlyArray<{ texte: string; href: string; externe?: boolean }>;
}

const Q = "\u00a0?";

export const FAQ_VISIBLES: ReadonlyArray<QuestionJournee> = [
  {
    q: `Qu’est-ce que la Journée IA${Q}`,
    r: `La Journée IA est une journée d’Axion-IA.com dans vos locaux : l’audit de votre entreprise le matin, la formation de jusqu’à ${PERSONNES_MAX} personnes l’après-midi, le point avec vous le soir, puis un rapport chiffré. Elle s’adresse aux entreprises, associations, collectivités et administrations, partout en France. Pour votre métier : l’IA par secteur.`,
    liens: [{ texte: "l’IA par secteur", href: "/fr/secteurs" }],
  },
  {
    q: `Combien coûte la Journée IA${Q}`,
    r: `La Journée IA coûte ${PRIX_HT}, soit ${PRIX_TTC}, pour jusqu’à ${PERSONNES_MAX} personnes formées : audit, formation, attestations et rapport chiffré. Au moins ${SEUIL_HT} de gains identifiés par an, sinon la journée est remboursée (conditions : CGV art. 47.10). Vous réglez sur devis écrit.`,
  },
  {
    q: `Et si l’audit trouve moins de ${SEUIL_HT} de gains${Q}`,
    r: `${REGLE_REMBOURSEMENT.phrase} ${CONDITION_GARANTIE}`,
  },
  {
    q: `Qu’est-ce que le Bras droit IA${Q}`,
    r: "Le Bras droit IA, c’est votre assistant intelligent : mis à votre disposition dès la fin de votre Journée IA, pour vous faire gagner des heures chaque semaine. Objectif : plus de productivité, plus de rentabilité. C’est une base mise à la disposition de tous les clients, à laquelle de nouveaux outils s’ajoutent au fil du temps.",
  },
  {
    q: `Combien de personnes la Journée IA peut-elle former${Q}`,
    r: `La formation de l’après-midi accueille, du dirigeant aux collaborateurs, jusqu’à ${PERSONNES_MAX} personnes. Pour une grande organisation, la journée se fait par site, par service ou par équipe ; au-delà de ${PERSONNES_MAX} personnes, sur devis. Pour d’autres équipes : nos formations IA.`,
    liens: [{ texte: "nos formations IA", href: "/fr/formations" }],
  },
  {
    q: `Que faut-il préparer pour la Journée IA${Q}`,
    r: "Pour la Journée IA, tout se passe dans votre entreprise, avec vos outils habituels. Le matin, nous faisons le point avec vous et vos responsables de service, puis nous allons voir là où il y a le plus à gagner (la cartographie de l’entreprise) ; l’après-midi, les personnes formées travaillent sur leurs tâches. Rien ne part sans votre accord : vous fixez avec nous ce que l’on confie à l’IA.",
    liens: [{ texte: "la cartographie de l’entreprise", href: "/fr/cartographie" }],
  },
  {
    q: `Que se passe-t-il après la Journée IA${Q}`,
    r: `Après la Journée IA, vous recevez votre rapport, avec le plan d’action sur 90 jours. La suite, c’est vous qui la décidez. Pour le mettre en place, vous recevez un devis écrit : la mise en place de l’IA. Pour un audit plus poussé : l’audit IA.`,
    liens: [
      { texte: "la mise en place de l’IA", href: "/fr/implementation" },
      { texte: "l’audit IA", href: "/fr/audit" },
    ],
  },
  {
    q: `Où a lieu la Journée IA${Q}`,
    r: "La Journée IA a lieu dans vos locaux, partout en France, en français. Elle peut aussi se faire en anglais. La date est fixée avec vous pendant l’échange, puis écrite dans le devis, avec l’adresse de chaque site. Une organisation à plusieurs sites choisit le site de départ. Voir où nous intervenons.",
    liens: [{ texte: "où nous intervenons", href: "/fr/implantations" }],
  },
];

/** Nombre de questions montrées d'emblée ; les autres sont sous « Autres questions » (repliées au téléphone seulement). */
export const FAQ_VISIBLES_D_EMBLEE = 3;

export const FAQ_TITRE = { avant: "Questions fréquentes sur la Journée ", accent: "IA" } as const;
export const FAQ_PLUS = {
  href: "/fr/faq",
  libelle: "Toutes les questions sur l’IA en entreprise",
} as const;

// ── Appel final ─────────────────────────────────────────────────────────────────────────────────────────────────────

export const APPEL_FINAL = {
  titre: {
    avant: "Et si votre travail vous rapportait ",
    accent: "enfin plus",
    apres: "\u00a0?",
  },
  appui: PREMIER_ECHANGE_ET,
  decide: { href: "/fr/contact", libelle: "Déjà décidé ? Fixons la date ensemble" },
} as const;
