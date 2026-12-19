// L'AFFICHE A4 de la Journée IA, version APPORTEUR, V2.2 (validée par Williams le 10/12/2026, journal 18:45 puis 19:20
// UTC) : elle REMPLACE toute autre fiche Journée IA. Module PUR (aucune base, aucun rendu) : les textes validés
// (maquette `AFFICHE-APPORTEUR-MAQUETTE.html`, reprise à l'identique) et le modèle de l'apporteur (nom, téléphone,
// photo, QR de SA page, couleurs).
//
// Règles de contenu (MEMO-JOURNEE-IA-DECISIONS-WILLIAMS.md, points 4 à 16) : ni questionnaire, ni durée du premier
// échange, ni « prix ferme », jamais « TPE et PME » seuls, jamais « obligatoire », jamais « collaborateurs », aucun
// point d'exclamation. Seule occurrence de « garanti » : « non garanti » (exemple de calcul, exigé par le juriste).
// Le Bras droit IA se dit comme l'offre publique (`bras-droit-ia.ts`) : jamais « gratuit », « offert » ni durée ;
// aucun kit conformité (ni les CGV ni l'offre publique ne le portent). RÈGLE : l'affiche ne promet jamais plus que
// les CGV (art. 47) et l'offre publique ; les prix, la déduction et le remboursement viennent des sources communes. Version apporteur : AUCUN bouton « Réserver un appel » ni adresse axion-ia.com/appel dans le texte :
// l'appel à l'action est l'apporteur (prénom, téléphone en grand, QR de sa page). Libellé : « Votre contact
// Axion-IA.com ».

import {
  DELAI_DEDUCTION_JOURS,
  CONDITIONS_DEDUCTION_COURT,
  DELAI_RAPPORT_JOURS_OUVRES,
  EXEMPLE_TYPE,
  REGLE_REMBOURSEMENT,
  SEUIL_REMBOURSEMENT_EUR,
  prixJourneeTtcEur,
} from "@/content/journee-ia-commun";
import { EFFECTIF_MAX } from "@/content/formations/effectif";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import { JOURNEE_IA_TIER, formatAmount } from "@/content/pricing";
import { formaterTelephone } from "../carte-visite";
import type { PaletteFiche } from "@/lib/equipe/palette";

export { CLE_AFFICHE_JOURNEE_IA } from "./catalogue";

export const LIBELLE_CONTACT = "Votre contact Axion-IA.com";

export const NB = "\u00A0";

/** « 1 490 € » : les montants viennent des constantes, avec des espaces insécables comme sur la maquette. */
const eur = (n: number): string =>
  formatAmount(n, "fr", { compact: true }).replace(/[\s\u202f]/g, NB);
const PRIX_EUR = eur(JOURNEE_IA_TIER.priceFlat ?? 0);
const PRIX_HT = `${PRIX_EUR}${NB}HT`;
const PRIX_TTC = `${eur(prixJourneeTtcEur())}${NB}TTC`;
const SEUIL_EUR = eur(SEUIL_REMBOURSEMENT_EUR);
const SEUIL_HT = `${SEUIL_EUR}${NB}HT`;
/** Prix par personne formée dans un groupe plein, arrondi à la dizaine supérieure (« moins de 100 € »). */
const PAR_PERSONNE = Math.ceil((JOURNEE_IA_TIER.priceFlat ?? 0) / EFFECTIF_MAX / 10) * 10;
/** L'exemple de calcul du verso (chiffres fictifs) : 4 personnes, 2 h par semaine, 30 € de l'heure. */
const EX_PERSONNES = 4;
const EX_HEURES = 2;
const EX_TAUX = 30;
const EX_GAIN_EUR = EX_PERSONNES * EX_HEURES * EXEMPLE_TYPE.semainesTravaillees * EX_TAUX;

/** Le bandeau du recto : trois moments de la journée. */
export const BANDEAU_JOUR: readonly { titre: string; texte: string; suite?: string }[] = [
  { titre: "Le matin", texte: `l'audit de vos tâches, chez${NB}vous.` },
  { titre: "L'après-midi", texte: `la formation de vos équipes (jusqu'à${NB}${EFFECTIF_MAX}).` },
  {
    titre: "Le soir",
    texte: "vous savez déjà où vous gagnez.",
    suite: `Puis votre rapport chiffré, sous ${DELAI_RAPPORT_JOURS_OUVRES}${NB}jours ouvrés.`,
  },
];

/** L'en-tête du héros (à droite du logo). */
export const ENTETE_RECTO = {
  offre: "La Journée IA",
  cible: "Entreprises, associations, collectivités",
  zone1: `dans vos locaux · ${PRIX_HT} en France métropolitaine,`,
  zone2: `sur devis outre-mer et hors de France (CGV art.${NB}47.5) · en français ou en anglais`,
} as const;

/** La promesse du héros et ses compléments. */
export const PROMESSE = {
  gains1: "de gains ",
  gains2: "identifiés",
  gains3: " par an.",
  // A6 (11/12/2026) : « Sinon, remboursée » juste sous « … de gains identifiés par an » ; aucune promesse de gain acquis.
  plancherGras: "Sinon, la journée est remboursée.",
  plancher: " Votre rapport chiffre les gains trouvés chez vous.",
  prix: `${PRIX_HT}`,
  /** Sous le prix du héros : la zone y est dite, la CGV 47.5 donnant un autre prix hors métropole. */
  prixBas: "une fois, en métropole",
  gain: `${SEUIL_EUR}`,
  /** Le nombre seul (« 10 000 »), le symbole € étant composé à part, en plus petit. */
  gainNombre: SEUIL_EUR.replace(/[\s\u00A0\u202f]*€$/, ""),
  chiffres: "Chiffrés dans votre rapport.",
  au: "Au",
  moins: "moins",
  renvoi: "Exemple de calcul au verso.",
} as const;

/** Le cachet du recto (quatre lignes). */
export const CACHET = ["Sinon,", "la journée est", "remboursée", "INTÉGRALEMENT."] as const;

/** Le titre de la pile des gains du recto (texte de la maquette, ici pour être testé). */
export const TITRE_PILE = { gras: "Rien qu'en prenant la journée, ", em: "vous gagnez :" } as const;

/** Le Bras droit IA : la carte vedette du recto. Formule de l'offre publique (`bras-droit-ia.ts`) : ni durée, ni « gratuit ». */
export const BRAS_DROIT = {
  titre: "Le Bras droit IA",
  badge: `Dès que vous êtes client`,
  sous: "votre assistant intelligent, mis à votre disposition",
  p1: "Il vous fait gagner des heures chaque semaine, sur chaque poste : ",
  pGras: `plus de productivité, plus de rentabilité`,
  p2: ".",
  postes: ["Un e-mail client rédigé", "Un compte rendu dicté", "Un devis relu avant envoi"],
  valeurHaut: `Exemple${NB}: 10${NB}min gagnées par jour`,
  valeur: `1${NB}semaine`,
  valeurBas: "de travail rendue par an, par personne.",
  etoiles: "***",
} as const;

/** Les six gains du recto (pile), dans l'ordre de la maquette. `val` : la valeur à droite (haut, grand, bas). */
export const GAINS_RECTO: readonly {
  titre: string;
  texte: string;
  gras?: string;
  etoiles?: string;
  val: { haut?: string; grand: string; bas?: string };
}[] = [
  {
    titre: `Au moins ${SEUIL_EUR} trouvés`,
    texte: "Sinon, journée remboursée intégralement. Gains chiffrés chez vous.",
    etoiles: "*",
    val: { haut: "par an", grand: `${SEUIL_EUR}` },
  },
  {
    titre: "Vos équipes formées",
    texte: `L'AI${NB}Act vous demande d'agir pour la maîtrise de l'IA de vos équipes${NB}: la formation y répond, attestation pour chacun.`,
    val: { haut: "jusqu'à", grand: `${EFFECTIF_MAX}${NB}pers.` },
  },
  {
    titre: "Votre rapport de gains",
    texte: `Vos gains en heures et en euros, sous ${DELAI_RAPPORT_JOURS_OUVRES}${NB}jours ouvrés.`,
    val: { haut: "le plan sur", grand: `90${NB}jours` },
  },
  {
    titre: "Votre structure mise en avant",
    texte: `Votre page sur Axion-IA.com, avec un lien vers votre site${NB}: pour être mieux trouvé.`,
    val: { haut: "sur", grand: "Google", bas: "et les IA" },
  },
  {
    titre: "La journée déduite de la suite",
    texte: `Automatisation ou intégration, devis signé sous ${DELAI_DEDUCTION_JOURS}${NB}jours${NB}: `,
    gras: "le prix de la journée est déduit.",
    etoiles: "**",
    val: { haut: "déduits", grand: `${PRIX_EUR}`, bas: "HT, métropole" },
  },
  {
    titre: "Une attestation pour chacun",
    texte: `Chaque personne formée reçoit son attestation de formation.`,
    val: { haut: "pour", grand: "chacun" },
  },
];

/** La case « Tout cela, pour » qui ferme la pile. */
export const TOTAL_PILE = {
  lbl: "Tout cela, pour",
  prix: `${PRIX_HT}`,
  fin: ", une fois, en métropole.",
  pers: `Moins de ${PAR_PERSONNE}${NB}€${NB}HT par personne formée (métropole, groupe de ${EFFECTIF_MAX}).`,
  pire: "Sinon, remboursée intégralement.",
  etoile: "*",
  mieux: " Gains chiffrés, non encaissés.",
} as const;

const sirenEspace = IDENTITE_LEGALE.siren.replace(/(\d{3})(?=\d)/g, `$1${NB}`);
const FIN_MENTION = `Conditions${NB}: axion-ia.com/conditions-generales. ${IDENTITE_LEGALE.legalName}, RCS ${IDENTITE_LEGALE.ville} ${sirenEspace}.`;
/** Les deux prix de la journée, tels que l'article 47.5 des CGV les fixe. */
const PRIX_CGV = `Prix de la journée (CGV art.${NB}47.5)${NB}: ${PRIX_HT} en France métropolitaine, sur devis outre-mer et hors de France${NB}; le prix applicable figure au devis. `;
const REMBOURSEMENT = `Gains chiffrés au rapport, non encaissés. Moins de ${SEUIL_HT} par an${NB}: journée remboursée intégralement (hors heures de dépassement et hors part payée par un financeur ; CGV art.${NB}47.10) sur demande écrite sous ${REGLE_REMBOURSEMENT.delaiDemandeJours} jours après la remise du rapport, décideur et équipe prévue présents à l'audit${NB}; un remboursement par SIREN ou groupe. `;
const DEDUCTION = `${CONDITIONS_DEDUCTION_COURT} `;

export const MENTION_RECTO = {
  gras1: "*",
  corps1: REMBOURSEMENT,
  gras2: "**",
  corps2: DEDUCTION,
  gras3: "***",
  corps3: `Exemple de calcul, non garanti. ${FIN_MENTION}`,
} as const;

export const MENTION_VERSO = {
  gras1: "*",
  corps1: REMBOURSEMENT,
  gras2: "**",
  corps2: `${DEDUCTION}${PRIX_CGV}${FIN_MENTION}`,
} as const;

/** Le haut du verso. */
export const ENTETE_VERSO = {
  sur1: "La Journée IA",
  sur2: " · Entreprises, associations, collectivités · France, outre-mer, étranger · FR / EN",
  titre1: `Au moins ${SEUIL_EUR} de gains `,
  titre2: "identifiés",
  titre3: ` par${NB}an.`,
  titre4: "Sinon, la journée est remboursée INTÉGRALEMENT.",
} as const;

/** L'exemple de calcul du verso (chiffres fictifs). */
export const EXEMPLE_VERSO = {
  titre: "Exemple de calcul,",
  sous: "pas un résultat client",
  gras1: `Chiffres fictifs${NB}:`,
  corps: ` ${EX_PERSONNES}${NB}personnes × ${EX_HEURES}${NB}h gagnées par semaine × ${EXEMPLE_TYPE.semainesTravaillees}${NB}semaines × ${EX_TAUX}${NB}€/h = `,
  gras2: `${eur(EX_GAIN_EUR)} par an.`,
  pied: "Les vôtres sont dans votre rapport, tâche par tâche.",
} as const;

export const ETAPES_VERSO: readonly { titre: string; texte: string }[] = [
  { titre: "On en parle.", texte: "Un échange gratuit, en visio ou par téléphone." },
  { titre: "La date.", texte: "Un devis, et c'est calé." },
  { titre: "Le matin, l'audit.", texte: `Dans vos locaux${NB}: où partent vos heures.` },
  {
    titre: "L'après-midi, la formation.",
    texte: `Jusqu'à ${EFFECTIF_MAX} personnes, sur leurs tâches.`,
  },
  {
    titre: "Le rapport.",
    texte: `Sous ${DELAI_RAPPORT_JOURS_OUVRES} jours ouvrés, avec le plan sur 90${NB}jours.`,
  },
];

export const TITRE_FRISE = {
  gras: "Comment ça se passe, ",
  em: "chez vous",
  cap: "Aucune suite imposée.",
} as const;

/** Le tableau du verso : l'équipe le soir, et chaque jour avec le Bras droit IA. */
export const TABLEAU_VERSO = {
  titre1: "Le soir, votre équipe sait faire. ",
  titre2: "Et chaque jour,",
  titre3: " son Bras droit IA l'aide.",
  badge: `Dès que vous êtes client`,
  entetes: ["Poste", "Le soir de la journée", "Chaque jour, avec le Bras droit IA"],
  lignes: [
    [
      "Direction",
      "ses priorités, tirées de l'audit",
      "courriers, synthèses et décisions préparés vite",
    ],
    [
      "Commercial",
      "compte rendu et relance, depuis une dictée",
      "relances et propositions prêtes en minutes",
    ],
    ["Accueil", "un brouillon de réponse client", "les réponses aux questions courantes"],
    [
      "Terrain",
      "un compte rendu propre, tiré de ses notes",
      "ses comptes rendus du jour, sans ressaisie",
    ],
    ["Comptabilité", "la formule de tableur qui manquait", "ses tableaux et synthèses du mois"],
    ["RH", "une offre d'emploi, en trois formats", "offres, notes et réponses aux salariés"],
  ],
} as const satisfies {
  titre1: string;
  titre2: string;
  titre3: string;
  badge: string;
  entetes: readonly string[];
  lignes: readonly (readonly string[])[];
};

/** Les deux cartes du verso : le remboursement, la déduction. */
export const CARTES_VERSO = {
  rembTitre1: "Le remboursement, ",
  rembTitre2: "en clair",
  remb1: `Votre rapport chiffre chaque gain, ligne par ligne, à partir de vos heures et de votre coût horaire${NB}: tout se vérifie. Moins de ${SEUIL_HT} par an${NB}? `,
  rembGras: "La journée vous est remboursée intégralement.",
  rembEtoile: "*",
  signe: "Williams Jullin, fondateur d'Axion-IA.com",
  dedTitre1: `Vous nous confiez l'automatisation ou l'intégration recommandée dans votre rapport, dans les ${DELAI_DEDUCTION_JOURS} jours${NB}? `,
  dedPrix: `Le prix de la journée`,
  dedTitre2: " est déduit",
  dedEtoiles: "**",
  dedPour: ", pour faire grimper votre productivité et votre rentabilité.",
  prixTtc: `${PRIX_HT} la journée en France métropolitaine (${PRIX_TTC}).`,
} as const;

export const QUESTIONS_VERSO: readonly {
  question: string;
  texte: string;
  gras?: string;
  etoiles?: string;
  fin?: string;
}[] = [
  {
    question: `« Et nos données${NB}? »`,
    texte: "La journée fixe avec vous ",
    gras: "ce qu'on confie à l'IA, et ce qu'on ne lui confie jamais.",
  },
  {
    question: `« Et après la journée${NB}? »`,
    texte: `Vous avancez seul avec le plan, ou vous nous confiez la suite${NB}: `,
    gras: "le prix de la journée est alors déduit.",
    etoiles: "**",
  },
  {
    question: "« Nous sommes une association, une collectivité. »",
    texte: `La journée est la même${NB}: l'audit part de vos tâches, quelles qu'elles soient.`,
  },
  {
    question: "« Nous utilisons déjà ChatGPT. »",
    texte: "Chacun s'en sert à sa façon. La journée donne à vos équipes ",
    gras: "des règles communes",
    fin: ", une méthode, et un Bras droit IA réglé sur vos métiers.",
  },
];

/** La note AI Act (art. 4), formulation validée par le juriste : « vous demande », jamais « obligatoire ». */
export const AI_ACT_VERSO = {
  a1: "L'",
  a2: "AI Act (art. 4)",
  a3: ` vous demande de prendre des mesures pour favoriser la maîtrise de l'IA de vos équipes${NB}: la formation de l'après-midi y répond, attestation pour chacun.`,
} as const;

/** L'appel à l'action de la bande du bas : « Parlons-en : appelez [Prénom]. », jamais de bouton. */
export const APPEL = {
  titre: "Parlons-en : ",
  verbe: "appelez ",
  sans: "Échange gratuit, sans engagement.",
} as const;

/** La bande d'appel en VERSION CLIENT (sans apporteur) : ni prénom, ni téléphone, ni QR, ni verbe « appelez ». */
export const APPEL_CLIENT = {
  titre: "Parlons-en : ",
  suite: "réservez votre Diagnostic IA.",
  adresse: "Axion-IA.com · axion-ia.com",
} as const;

/** Les couleurs de l'affiche : celles de la page web v4 de la personne (palette = `presenteeComme`, jamais le prénom). */
export interface CouleursAffiche {
  /** Or (elle), anis (lui) ou safran (sans palette) : chiffres, badges, cachet, bouton sur fond sombre. */
  clair: string;
  /** Pastille du Bras droit IA : or vif de la maquette (jaune charte), identique pour tous. */
  badge: string;
  /** Accent des mots en italique du héros et de la bande d'appel : l'or/anis de la palette, sinon le corail de la charte. */
  corail: string;
  /** Prune, vert, ou brique : liseré de la photo et initiales. */
  perso: string;
  /** Halos du fond sombre ; `null` : le fond sombre sans halo (dégradé encre → mocha d'origine). */
  halos: { a: string; b: string; c: string } | null;
}

export function couleursAffiche(palette: PaletteFiche | null): CouleursAffiche {
  if (palette === "collaboratrice")
    return {
      clair: "#e5a419",
      badge: "#e5a419",
      corail: "#e5a419",
      perso: "#8c1d5e",
      halos: { a: "#8c1d5e", b: "#e5a419", c: "#b23f16" },
    };
  if (palette === "collaborateur")
    return {
      clair: "#bcc93c",
      badge: "#bcc93c",
      corail: "#bcc93c",
      perso: "#1c5b38",
      halos: { a: "#1c6e42", b: "#bcc93c", c: "#b23f16" },
    };
  return { clair: "#ffb000", badge: "#ffb21a", corail: "#eb8560", perso: "#b23f16", halos: null };
}

export interface DonneesAffiche {
  prenom: string;
  nom: string;
  telephone: string | null | undefined;
  /** Photo déposée (JPEG ou PNG) ; absente : un monogramme. */
  photo: Buffer | null;
  /** Adresse du QR : la page web de la personne si elle est en ligne, sinon sa carte ; vide = aucun QR (jamais /appel : il contournerait l'apporteur). */
  urlQr: string;
  /** La page de la personne est en ligne : le QR y mène (légende « la page de Camille »). */
  pageEnLigne: boolean;
  palette: PaletteFiche | null;
}

export interface ModeleAffiche {
  nomComplet: string;
  prenom: string;
  initiales: string;
  telephone: string | null;
  photo: Buffer | null;
  urlQr: string;
  legendeQr: string;
  couleurs: CouleursAffiche;
  /** Version client : la bande d'appel ne porte aucune personne (ni nom, ni photo, ni téléphone, ni QR). */
  sansApporteur: boolean;
}

function propre(v: string | null | undefined, max: number): string {
  return (v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Le modèle : tolère l'absence de photo, de téléphone, voire de nom (jamais de plantage). */
export function modeleAffiche(d: DonneesAffiche): ModeleAffiche {
  const prenom = propre(d.prenom, 40);
  const nom = propre(d.nom, 60);
  const nomComplet = [prenom, nom.toLocaleUpperCase("fr-FR")].filter(Boolean).join(" ");
  const initiales =
    [prenom, nom]
      .map((x) => x.charAt(0))
      .join("")
      .toLocaleUpperCase("fr-FR") || "A";
  return {
    nomComplet,
    prenom,
    initiales,
    telephone: d.telephone ? formaterTelephone(d.telephone) : null,
    photo: d.photo,
    urlQr: d.urlQr,
    legendeQr:
      d.pageEnLigne && prenom !== ""
        ? `Scannez : la page de ${prenom}`
        : "Scannez pour en savoir plus",
    couleurs: couleursAffiche(d.palette),
    sansApporteur: false,
  };
}

/** Le modèle de l'affiche en VERSION CLIENT : aucune personne, palette neutre, aucun QR (`urlQr` vide). */
export function modeleAfficheClient(): ModeleAffiche {
  return {
    nomComplet: "",
    prenom: "",
    initiales: "",
    telephone: null,
    photo: null,
    urlQr: "",
    legendeQr: "",
    couleurs: couleursAffiche(null),
    sansApporteur: true,
  };
}
