/**
 * Challenges d'apporteurs — thèmes, kits du mois, jalons et bilans (lot 5-G4).
 *
 * Données et fonctions PURES : aucune lecture de base, aucun envoi, aucun rappel. L'apporteur copie
 * et envoie lui-même, s'il le souhaite. Les e-mails relèvent d'un autre lot.
 *
 * ÉTEINT (rien n'est rendu) tant que `APPORTEUR_CHALLENGES_PALIERS_ENABLED` et
 * `APPORTEUR_CHALLENGES_CONSOLE_ENABLED` ne valent pas tous les deux "true".
 *
 * Dates : jours civils de Paris, `AAAA-MM-JJ`. Les thèmes ne couvrent que 2027.
 */
import { challengesConsoleActifs } from "./interrupteur-challenges-console";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";

const actif = () => challengesPaliersActifs() && challengesConsoleActifs();

export type Saison = "Lancement" | "Élan" | "Calme et rentrée" | "Fin d’année";
export type CouleurSaison = "brique" | "or" | "vert" | "prune";

const COULEURS: Record<Saison, CouleurSaison> = {
  Lancement: "brique",
  Élan: "or",
  "Calme et rentrée": "vert",
  "Fin d’année": "prune",
};

/** Mention portée par chaque exemple : aucun n'est un cas vécu. */
export const EXEMPLE_TYPE = "Exemple type, non tiré d'un client réel.";

interface Theme {
  theme: string;
  saison: Saison;
  /** Phrase d'ouverture du message du mois ; `null` : aucune. */
  accroche: string | null;
  /** Ce que l'apporteur dit à un dirigeant qu'il connaît. */
  phrase: string;
  questionOuverture: string;
  /** Avant / après d'une tâche précise. */
  avantApres: string;
}

export interface KitDuMois {
  theme: string;
  saison: Saison;
  couleur: CouleurSaison;
  accroche: string | null;
  message: string;
  questionOuverture: string;
  exemple: string;
}

/** Le message à copier : la phrase du mois, l'offre, et le lien d'intérêt dit clairement. */
const message = (phrase: string) =>
  [
    "Bonjour,",
    phrase,
    "Axion-IA.com propose un premier échange gratuit, en visio ou au téléphone, sans engagement.",
    "Je présente des entreprises à Axion-IA.com, et Axion-IA.com me rémunère si un contrat en découle.",
    "Voulez-vous que je vous transmette le lien ?",
  ].join(" ");

const THEMES: Readonly<Record<string, Theme>> = {
  "2027-01": {
    theme: "Bien démarrer l’année",
    saison: "Lancement",
    accroche: null,
    phrase:
      "en ce début d’année, je pense à la façon dont votre entreprise pourrait gagner en marge.",
    questionOuverture: "Qu’aimeriez-vous voir changer dans votre entreprise cette année ?",
    avantApres:
      "Avant : un devis se prépare le soir à partir de notes éparses. Après : un brouillon est prêt à partir des notes, et vous le validez.",
  },
  "2027-02": {
    theme: "Le temps retrouvé",
    saison: "Lancement",
    accroche:
      "Beaucoup de dirigeants de TPE perdent des heures sur des tâches qui se répètent : un message court à copier et un exemple concret sont dans votre espace pour en parler en une minute.",
    phrase:
      "certaines tâches reviennent chaque semaine et pourraient sans doute se préparer toutes seules.",
    questionOuverture: "Quelle tâche refaites-vous chaque semaine à l’identique ?",
    avantApres:
      "Avant : les factures reçues sont saisies une par une. Après : elles sont lues et préremplies, et une personne contrôle.",
  },
  "2027-03": {
    theme: "Le printemps des TPE",
    saison: "Lancement",
    accroche:
      "Commerces, artisans, services de proximité : un message court et un exemple concret sont dans votre espace.",
    phrase:
      "dans un métier de proximité, les demandes arrivent souvent pendant que l’on travaille.",
    questionOuverture: "Quand un client vous écrit pendant une intervention, qui lui répond ?",
    avantApres:
      "Avant : les messages attendent le soir. Après : une réponse est préparée dans la journée, et vous l’envoyez d’un geste.",
  },
  "2027-04": {
    theme: "Avant les ponts de mai",
    saison: "Élan",
    accroche:
      "Un rendez-vous pris maintenant se tient avant la coupure : un message pour proposer un créneau est dans votre espace.",
    phrase:
      "avant les jours fériés de mai, un moment pour faire le point peut se poser dès maintenant.",
    questionOuverture: "Comment préparez-vous le planning quand les jours fériés s’enchaînent ?",
    avantApres:
      "Avant : le planning se refait à la main à chaque absence. Après : une proposition tient compte des absences, et vous l’ajustez.",
  },
  "2027-05": {
    theme: "Des idées concrètes",
    saison: "Élan",
    accroche:
      "Des exemples avant et après, fournis par Axion-IA.com, sont dans votre espace : de quoi montrer simplement ce que change une Journée IA.",
    phrase:
      "une Journée IA part de vos tâches réelles, dans vos locaux : audit le matin, formation l’après-midi.",
    questionOuverture: "Si une seule tâche pouvait changer chez vous, laquelle choisiriez-vous ?",
    avantApres:
      "Avant : un compte rendu de visite s’écrit de mémoire. Après : quelques phrases dictées donnent un brouillon à relire.",
  },
  "2027-06": {
    theme: "Le bilan de mi-année",
    saison: "Élan",
    accroche:
      "Bon moment pour proposer à un chef d’entreprise de faire le point avant l’été : le message est dans votre espace.",
    phrase: "à mi-année, il est utile de regarder ce qui rentre, ce qui sort et ce qui reste.",
    questionOuverture: "Depuis janvier, qu’est-ce qui vous a le plus coûté à organiser ?",
    avantApres:
      "Avant : les chiffres du mois se rassemblent dans plusieurs fichiers. Après : un tableau unique se remplit, et vous le vérifiez.",
  },
  "2027-07": {
    theme: "L’été tranquille",
    saison: "Calme et rentrée",
    accroche:
      "Des rendez-vous courts, des entreprises qui lèvent le pied : rien de plus à faire que d’habitude.",
    phrase: "l’été laisse parfois un moment pour réfléchir à l’organisation, sans rien décider.",
    questionOuverture: "Pendant les congés, qu’est-ce qui reste en attente chez vous ?",
    avantApres:
      "Avant : les consignes sont dans la tête d’une seule personne. Après : elles sont écrites et se retrouvent par une question simple.",
  },
  "2027-08": {
    theme: "Préparer la rentrée",
    saison: "Calme et rentrée",
    accroche:
      "Poser dès maintenant un rendez-vous pour septembre : le message est dans votre espace.",
    phrase:
      "si le sujet vous parle, un échange peut se caler en septembre, au jour qui vous convient.",
    questionOuverture: "Qu’aimeriez-vous avoir mis en ordre avant la rentrée ?",
    avantApres:
      "Avant : chaque nouvelle demande est recopiée d’un outil à l’autre. Après : elle est reportée toute seule, et vous la contrôlez.",
  },
  "2027-09": {
    theme: "La rentrée",
    saison: "Calme et rentrée",
    accroche: "Nouveaux projets, nouvelles décisions : le kit de rentrée est dans votre espace.",
    phrase:
      "la rentrée apporte de nouveaux projets, et c’est un bon moment pour parler de développement.",
    questionOuverture: "Quel projet voulez-vous lancer cette rentrée, et qu’est-ce qui le freine ?",
    avantApres:
      "Avant : les demandes de contact dorment dans une boîte commune. Après : elles sont triées, et une personne répond à chacune.",
  },
  "2027-10": {
    theme: "Les budgets de fin d’année",
    saison: "Fin d’année",
    accroche:
      "Des dépenses à engager avant le 31 décembre : un message prêt à copier est dans votre espace.",
    phrase: "si vous préparez vos dépenses de fin d’année, la Journée IA peut en faire partie.",
    questionOuverture: "Quelles dépenses préparez-vous pour la fin de l’année ?",
    avantApres:
      "Avant : les échéances de paiement se suivent de mémoire. Après : une liste à jour les montre, et vous décidez quoi écrire.",
  },
  "2027-11": {
    theme: "Prêts pour l’an prochain",
    saison: "Fin d’année",
    accroche:
      "Préparer 2028 avec les dirigeants que vous connaissez : le message est dans votre espace.",
    phrase: "l’an prochain se prépare maintenant, à commencer par l’organisation du travail.",
    questionOuverture: "Qu’est-ce que vous ne voulez plus faire de la même façon l’an prochain ?",
    avantApres:
      "Avant : la veille des appels d’offres prend une matinée. Après : une sélection arrive prête à lire, et vous choisissez.",
  },
  "2027-12": {
    theme: "Le bilan de l’année",
    saison: "Fin d’année",
    accroche:
      "Votre récapitulatif personnel de l’année arrive dans votre espace, avec nos remerciements.",
    phrase: "en fin d’année, je fais le tour des personnes à qui un échange pourrait être utile.",
    questionOuverture: "De cette année, que garderiez-vous et que changeriez-vous ?",
    avantApres:
      "Avant : le bilan de l’année se reconstitue document par document. Après : une synthèse est préparée, et vous la corrigez.",
  },
};

/** Le kit du mois qui contient `jour`, ou null (éteint, jour illisible ou hors 2027). */
export function kitDuMois(jour: string): KitDuMois | null {
  const mois = jour.slice(0, 7);
  const t = actif() && Object.hasOwn(THEMES, mois) ? THEMES[mois] : undefined;
  if (!t) return null;
  return {
    theme: t.theme,
    saison: t.saison,
    couleur: COULEURS[t.saison],
    accroche: t.accroche,
    message: message(t.phrase),
    questionOuverture: t.questionOuverture,
    exemple: `${EXEMPLE_TYPE} ${t.avantApres}`,
  };
}

/** Trois leçons de cinq minutes. La feuille de vérification n'est lue que par l'apporteur : rien n'est enregistré. */
export interface MiniLecon {
  titre: string;
  lecon: string;
  verifications: readonly string[];
}

const LECONS: readonly MiniLecon[] = [
  {
    titre: "Poser la question d’ouverture",
    lecon:
      "Partez d’une tâche de la personne, pas d’un outil. Posez une question, puis écoutez la réponse jusqu’au bout.",
    verifications: ["Ma question porte sur une tâche précise.", "Je laisse la personne répondre."],
  },
  {
    titre: "Présenter la Journée IA en une phrase",
    lecon:
      "Dites : dans vos locaux, audit le matin, formation l’après-midi sur vos tâches. N’annoncez aucun résultat.",
    verifications: ["Ma phrase tient en une respiration.", "Je ne promets aucun gain."],
  },
  {
    titre: "Préparer un rendez-vous",
    lecon:
      "Notez le métier, la tâche évoquée et la personne qui décide. Proposez le lien, et laissez la personne choisir.",
    verifications: [
      "Je sais de quelle tâche nous avons parlé.",
      "La personne choisit elle-même son créneau.",
    ],
  },
];

export function miniLecons(): readonly MiniLecon[] {
  return actif() ? LECONS : [];
}

const JALONS: readonly number[] = [1, 5, 10, 25];

/** Le remerciement de la Journée IA numéro `numero` dans l'année, ou null (numéro sans jalon). */
export function messageDeJalon(numero: number): string | null {
  if (!actif() || !JALONS.includes(numero)) return null;
  return `Votre ${numero === 1 ? "1re" : `${numero}e`} Journée IA de l’année est enregistrée. Merci.`;
}

export interface Bilan {
  /** `null` : bilan de l'année. */
  saison: Saison | null;
  /** Jour d'envoi. */
  jour: string;
}

const BILANS: Readonly<Record<string, Saison | null>> = {
  "2027-04-10": "Lancement",
  "2027-07-10": "Élan",
  "2027-10-10": "Calme et rentrée",
  "2028-02-15": null,
};

/** Le bilan prévu ce jour-là, ou null. */
export function bilanAEnvoyer(jour: string): Bilan | null {
  if (!actif() || !Object.hasOwn(BILANS, jour)) return null;
  return { saison: BILANS[jour] ?? null, jour };
}

/**
 * Relevé factuel : les Journées IA de l'apporteur lui-même, comptées à la date du bilan, fournies par
 * l'appelant (ce fichier ne compte rien). Zéro Journée : aucun message, pour ne jamais faire reproche.
 */
export function texteDuBilan(bilan: Bilan, journees: number): string | null {
  if (!actif() || !Number.isInteger(journees) || journees < 1) return null;
  const [annee, mois, jour] = bilan.jour.split("-");
  const titre = bilan.saison
    ? `de la saison « ${bilan.saison} »`
    : `de l’année ${Number(annee) - 1}`;
  const s = journees > 1 ? "s" : "";
  const compte = `${journees} Journée${s} IA apportée${s}, facturée${s} et payée${s} en entier`;
  const suite = bilan.saison ? " Une Journée payée plus tard entre dans le bilan suivant." : "";
  return `Votre bilan ${titre}, au ${jour}/${mois}/${annee} : ${compte}.${suite} Merci.`;
}
