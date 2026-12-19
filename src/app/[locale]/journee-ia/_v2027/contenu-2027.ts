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
  DELAI_RAPPORT_JOURS_OUVRES,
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
const PERSONNES_MAX = 15;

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
export const TITRE_META = "Journée IA : audit et formation IA chez vous";

export const DESCRIPTION_META = `Journée IA chez vous : audit le matin, équipes formées l’après-midi. ${PRIX_HT}, remboursée si moins de ${SEUIL_HT} de gains identifiés par an (CGV 47.10).`;

export const OG_IMAGE_ALT = `Journée IA d’Axion-IA.com : ${PRIX_HT}, au moins ${SEUIL_HT} de gains identifiés par an, sinon la journée est remboursée sous conditions.`;

/** Date de dernière mise à jour éditoriale de ce corps (visible, `dateModified`). */
export const DATE_MAJ_ISO = "2026-12-16";
export const DATE_MAJ_LISIBLE = "16 décembre 2026";

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Journée IA", href: CHEMIN },
] as const;

// ── Premier écran : titre, quatre piliers, prix, En bref ────────────────────────────────────────────────────────────

export const H1 = {
  /** Première ligne du titre (maquette) : en petit, au-dessus de la promesse. */
  pre: "Journée IA, chez vous\u00a0:",
  avant: "au moins ",
  accent: SEUIL_EUR,
  apres: " HT de gains identifiés par an",
} as const;

/** Une seule phrase, lue à voix haute et par les robots (`speakable` : `[data-en-bref]`). */
export const EN_BREF = `La Journée IA, c’est Axion-IA.com dans vos locaux, partout en France, pour les entreprises, associations, collectivités et administrations : audit le matin, équipes formées l’après-midi. Elle coûte ${PRIX_HT}, remboursée si moins de ${SEUIL_HT} de gains identifiés par an, sur demande écrite (conditions : CGV art. 47.10).`;

export const PILIERS = [
  {
    id: "p1",
    icone: "j-euro",
    gros: SEUIL_EUR,
    court: "HT de gains identifiés par an, sinon remboursée",
    long: null,
    conditions: true,
  },
  {
    id: "p2",
    icone: "j-equipe",
    gros: `Jusqu’à ${PERSONNES_MAX}`,
    court: "personnes formées, attestation",
    long: " par personne, article 4 de l’AI Act",
    conditions: false,
  },
  {
    id: "p3",
    icone: "j-briques",
    gros: "Le Bras droit IA",
    court: "votre assistant intelligent",
    long: " : mis à votre disposition dès que vous êtes client, il vous fait gagner des heures chaque semaine",
    conditions: false,
  },
  {
    id: "p4",
    icone: "j-bouclier",
    gros: "Kit conformité IA",
    court: "inclus",
    long: " : registre IA, preuves de formation : il vous aide à être en règle",
    conditions: false,
  },
] as const;

export const PRIX_HERO = {
  /** Lu par les lecteurs d'écran (le visuel est en deux lignes). */
  phrase: `${PRIX_HT} la journée, dans vos locaux, partout en France.`,
  petit: "la journée, chez vous",
  tamponAlt: "Sinon remboursée, sous conditions : voir les conditions de remboursement.",
} as const;

// ── « Tout ce que vous recevez » ────────────────────────────────────────────────────────────────────────────────────

export const RECEVEZ = {
  titre: { avant: "Tout ce que vous ", accent: "recevez" },
  cartes: [
    {
      image: "gain-euro",
      texte: `Au moins ${SEUIL_HT} de gains identifiés par an, sinon remboursée`,
      conditions: "*",
    },
    {
      image: "gain-formation",
      texte: `Vos équipes formées, jusqu’à ${PERSONNES_MAX}, une attestation par personne, article 4 de l’AI Act`,
    },
    {
      image: "gain-bras-droit",
      texte:
        "Le Bras droit IA, votre assistant intelligent : il vous fait gagner des heures chaque semaine",
    },
    {
      image: "gain-kit",
      texte: "Le kit conformité IA, inclus : registre IA, preuves de formation",
    },
  ],
  lignes: [
    {
      icone: "j-heures",
      fort: "Dès le soir, vous savez où vous gagnez des heures.",
      detail: "Priorités classées avec vous.",
    },
    {
      icone: "j-rapport",
      fort: "Un rapport en heures et en euros.",
      detail: `Plan d’action priorisé, sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés.`,
    },
    {
      icone: "j-vitrine",
      fort: "Votre entreprise sur Axion-IA.com, avec un lien vers votre site.",
      detail: "Accord écrit.",
    },
    {
      icone: "j-retour",
      fort: "Une suite avantageuse.",
      detail: `Vos ${PRIX_HT} déduits si vous nous confiez une automatisation ou une intégration dans les ${DELAI_DEDUCTION_JOURS} jours (pas les formations ni les audits).`,
      conditions: "**",
    },
    { icone: "j-lieu", fort: "Dans vos locaux, partout en France.", detail: null },
    {
      icone: "j-echange",
      fort: "Un premier échange gratuit,",
      detail: "en visio ou par téléphone, sans engagement.",
    },
  ],
  toutCela: { debut: "Tout cela, pour", prix: PRIX_HT },
  parPersonne: plafondParPersonne(),
  perimetre: "Les autres prestations sont sur devis.",
  rembourse: {
    fort: `Au moins ${SEUIL_HT} de gains identifiés par an. Sinon, la journée est remboursée intégralement.`,
    detail: `Sur demande écrite, hors heures de dépassement (CGV art. 47.10). ${CONDITION_GARANTIE}`,
  },
  gratuit: PREMIER_ECHANGE_ET,
  note: {
    lien: "Conditions de remboursement et de la suite",
    suite: ` · devis de mise en place recommandée dans votre rapport, au moins ${eur(SEUIL_DEVIS_DEDUCTION_EUR)} HT hors abonnements, hébergement et maintenance, une seule fois ; ni les formations ni les audits ; pas si la journée est remboursée.`,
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
      alt: "Deux personnes devant un grand panneau d’outils : l’audit de la journée, service par service, chez le client.",
      titre: "Le matin, l’audit.",
      inverse: false,
      texte:
        "On part de vos tâches et, si vous le voulez, de vos comptes\u202f: votre bilan, les lignes à améliorer. Du concret.",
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
      texte: "Une attestation chacune, article 4 de l’AI Act.",
      lien: { href: "/fr/faq/ai-act-2026", libelle: "L’AI Act en détail" },
    },
    {
      id: "soir",
      scene: "scene-soir",
      alt: "Le point du soir : un tableau de priorités classées, la ville au coucher du soleil derrière la fenêtre.",
      titre: "Le soir, vos priorités.",
      inverse: false,
      texte:
        "Vous savez où vous gagnez\u202f: du temps pour vos équipes, de la marge, un meilleur service.",
    },
    {
      id: "rapport",
      scene: "scene-apres",
      alt: "Un calendrier de dix jours ouvrés dont le dernier est coché, et la feuille du rapport sur le bureau.",
      titre: "Ensuite, votre rapport.",
      inverse: true,
      geant: { avant: "", nombre: String(DELAI_RAPPORT_JOURS_OUVRES), apres: "jours ouvrés" },
    },
  ],
} as const;

// ── Avant de signer, rien à perdre ──────────────────────────────────────────────────────────────────────────────────

export const AVANT = {
  titre: { avant: "Avant de signer, vous gardez ", accent: "la main" },
  sceneAlt: "Un artisan prend un appel dans son atelier à l’aube, sa camionnette devant la maison.",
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
    `Dans votre rapport, remis sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés après la journée, nous chiffrons ce que votre entreprise peut gagner sur une année pleine en appliquant le plan : pour chaque tâche retenue, les heures gagnées par semaine × ${EXEMPLE_TYPE.semainesTravaillees} semaines × le coût horaire charges comprises que vous nous indiquez, les dépenses évitées, et les erreurs, retards et pénalités évités. Ce coût n’est jamais retenu en dessous du salaire minimum horaire brut majoré de ${MAJORATION_PLANCHER_COUT_HORAIRE_PCT} %, sauf pour les heures de bénévoles d’une association, comptées au coût que vous déclarez. Nous retirons seulement le coût des abonnements et licences des outils nécessaires.`,
    exempleCalcul(),
    "Nous n’annonçons jamais un gain à l’avance.",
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

// ── Chez vous, du dirigeant seul au grand groupe ────────────────────────────────────────────────────────────────────

export const STRUCTURES = {
  titre: { avant: "Chez vous, du dirigeant seul au grand ", accent: "groupe" },
  alt: "Six structures côte à côte, de la maison d’artisan à la tour de grand groupe.",
  ligne1: [
    { nom: "Artisan", exemple: "Bons d’intervention." },
    { nom: "TPE · PME", exemple: "Rapports mensuels." },
    { nom: "ETI", exemple: "Veille réglementaire." },
  ],
  ligne2: [
    { nom: "Association", exemple: "Subventions." },
    { nom: "Collectivité", exemple: "Arrêtés." },
    { nom: "Grand groupe", exemple: "Appels d’offres." },
  ],
} as const;

// ── Le Bras droit IA : la phrase validée, aucune fonction ───────────────────────────────────────────────────────────

export const BRAS_DROIT = {
  titre: { avant: "Le Bras droit IA, votre assistant ", accent: "intelligent" },
  appui: "Il vous fait gagner des heures chaque semaine.",
  alt: "Un espace de travail auquel s’ajoutent des briques, au fil du temps.",
  evolutif:
    "Une base mise à disposition de tous nos clients : de nouveaux outils s’y ajoutent au fil du temps.",
  lien: { href: "/fr", libelle: "Voir le Bras droit IA" },
} as const;

// ── Qui vient chez vous (la carte est celle du site : membres publiés seulement) ────────────────────────────────────

export const QUI_VIENT = {
  titre: { avant: "Qui vient chez ", accent: "vous" },
  phrase: "Un spécialiste de l’équipe Axion-IA.com vient chez vous.",
  lien: { href: "/fr/equipe#carte", libelle: "Voir l’équipe d’Axion-IA.com" },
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
    r: `La Journée IA est une journée d’Axion-IA.com dans vos locaux : l’audit de vos tâches le matin, la formation de jusqu’à ${PERSONNES_MAX} personnes l’après-midi, le point avec vous le soir, puis un rapport chiffré sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés. Elle s’adresse aux entreprises, associations, collectivités et administrations, partout en France. Pour votre métier : l’IA par secteur.`,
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
    r: "Le Bras droit IA, c’est votre assistant intelligent : mis à votre disposition dès que vous êtes client, il vous fait gagner des heures chaque semaine. Plus de productivité, plus de rentabilité. C’est une base mise à la disposition de tous les clients, à laquelle de nouveaux outils s’ajoutent au fil du temps.",
  },
  {
    q: `Combien de personnes la Journée IA peut-elle former${Q}`,
    r: `La formation de l’après-midi accueille, du dirigeant aux collaborateurs, jusqu’à ${PERSONNES_MAX} personnes. Pour une grande organisation, la journée se fait par site, par service ou par équipe ; au-delà de ${PERSONNES_MAX} personnes, sur devis. Pour d’autres équipes : nos formations IA. Le texte officiel de l’article 4 : règlement (UE) 2024/1689 sur EUR-Lex.`,
    liens: [
      { texte: "nos formations IA", href: "/fr/formations" },
      {
        texte: "règlement (UE) 2024/1689 sur EUR-Lex",
        href: "https://eur-lex.europa.eu/eli/reg/2024/1689/oj",
        externe: true,
      },
    ],
  },
  {
    q: `Que faut-il préparer pour la Journée IA${Q}`,
    r: "Pour la Journée IA, tout se passe chez vous, avec vos outils habituels. Le matin, chaque service nous reçoit à son tour (la cartographie de l’entreprise) ; l’après-midi, les personnes formées travaillent sur leurs tâches. Rien ne part sans votre accord : vous fixez avec nous ce que l’on confie à l’IA.",
    liens: [{ texte: "la cartographie de l’entreprise", href: "/fr/cartographie" }],
  },
  {
    q: `Que se passe-t-il après la Journée IA${Q}`,
    r: `Après la Journée IA, vous recevez votre rapport sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés, avec le plan d’action sur 90 jours. La suite, c’est vous qui la décidez. Pour le mettre en place, vous recevez un devis écrit : la mise en place de l’IA. Pour un audit plus poussé : l’audit IA.`,
    liens: [
      { texte: "la mise en place de l’IA", href: "/fr/implementation" },
      { texte: "l’audit IA", href: "/fr/audit" },
    ],
  },
  {
    q: `Où a lieu la Journée IA${Q}`,
    r: "La Journée IA a lieu dans vos locaux, partout en France, en français. La date est fixée avec vous pendant l’échange, puis écrite dans le devis, avec l’adresse de chaque site. Une organisation à plusieurs sites choisit le site de départ. Voir où nous intervenons.",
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
  titre: { avant: "Où partent vos heures\u00a0? ", accent: "Parlons-en." },
  appui: PREMIER_ECHANGE_ET,
  decide: { href: "/fr/contact", libelle: "Déjà décidé ? Fixons la date ensemble" },
} as const;
