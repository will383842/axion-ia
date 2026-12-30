/**
 * Textes du Simulateur de gains v2027 (maquette `26-aiact-guide-simulateur/maquette-simulateur.html`, 16/12/2026).
 * Page canonique `/fr/roi` (clé `simulateur`) ; `/fr/simulateur` (variante tunnel, `noindex`) reste inchangée.
 *
 * ⛔ AUCUN chiffre de résultat n'est écrit ici : les seuls nombres affichés sont les CONSTANTES DU MODÈLE
 * (`ROI_MODEL_CONSTANTS`, `AUTOMATABLE_TASKS`, `CAPACITY_GUARD_SHARE`), lues, jamais recopiées. Le calcul reste celui du
 * composant `SimulatorFlow` (conservé tel quel). Aucun prix, aucun délai chiffré, aucune durée promise.
 */
import { PREMIER_CONTACT } from "@/content/offre";
import { CAPACITY_GUARD_SHARE, ROI_MODEL_CONSTANTS } from "@/content/roi/model/types";
import { AUTOMATABLE_TASKS } from "@/content/roi/model/tasks";
import { dateRoute } from "@/lib/seo/fraicheur";

/**
 * Typographie française de la maquette : espace insécable avant « : » « % » « » » et les unités, fine (U+202F) seulement dans le titre et la phrase « limites », posée à la main.
 * Posée ICI, à la définition, pour que le texte visible et le JSON-LD restent identiques.
 */
export function typo(t: string): string {
  return t
    .replace(/ ([?;!:%»])/g, "\u00a0$1")
    .replace(/« /g, "«\u00a0")
    .replace(/(\d) (?=\d{3}\b)/g, "$1\u00a0")
    .replace(/(\d) (h|heures|jours)\b/g, "$1\u00a0$2");
}

export const CLE_PAGE = "simulateur" as const;
export const CHEMIN = "/roi";

/** Titre et description : ceux de l'ancienne page (FICHE-SEO : « conservés »). Verrouillé par le test du corps. */
export const TITRE_META = "Quelles tâches automatiser d’abord ? Gratuit · Axion-IA.com";
export const DESCRIPTION_META =
  "Quelles tâches automatiser en premier ? Une dizaine de questions sur vos volumes réels, un rapport gratuit sans inscription, avec feuille de route.";

export const DATE_MAJ_ISO = dateRoute(CHEMIN);

export const H1 = {
  avant: "Quelles tâches confier à l’IA en premier ",
  accent: "pour gagner le plus",
  apres: "\u202f?",
} as const;

export const EN_BREF = typo(
  "Le simulateur gratuit d’Axion-IA.com montre où votre entreprise récupère le plus de temps et d’argent avec l’IA. Une dizaine de questions sur vos " +
    "volumes, un rapport sans inscription : temps et argent récupérables en fourchette, feuille de route, limites assumées.",
);

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: "Ressources", href: "/ressources" },
  { nom: "Simulateur de gains", href: CHEMIN },
] as const;

/** Quatre éléments multipliés ; le dernier est réglable dans l'outil (bornes lues dans le modèle). */
export const FORMULE = [
  { nom: "Volume", detail: "Combien de fois, par an." },
  { nom: "Temps par tâche", detail: "Une fois, de référence." },
  { nom: "Part supprimable", detail: typo("Jamais 100 %.") },
  { nom: "Coût horaire chargé", detail: "Réglable." },
] as const;
export const FORMULE_RESULTAT = {
  avant: "= des ",
  mot1: "heures",
  milieu: " récupérables, puis des ",
  mot2: "euros",
} as const;

export const RAPPORT = [
  {
    titre: "Vos 5 premières tâches",
    texte: "Volume, gain annuel et délai de mise en œuvre pour chacune.",
  },
  { titre: "Temps et argent récupérables", texte: "Sur l’année, avec leur fourchette." },
  { titre: "Une feuille de route", texte: "Trois vagues, de la plus simple à la plus lourde." },
  { titre: "Le gain par fonction", texte: "Administratif, commercial, RH, finance…" },
  { titre: "Ce qui ne s’automatise pas", texte: "Dit clairement, pour ne rien surestimer." },
] as const;

export const COUTS = [
  { libelle: "Les abonnements et licences", picto: "cog" },
  { libelle: "La relecture humaine", picto: "pen" },
  { libelle: "L’entretien annuel", picto: "audit" },
  { libelle: "La mise en place", picto: "form" },
] as const;

/** Pictos de la maquette : quatre éléments de la formule, cinq cartes du rapport (même ordre que les listes). */
export const PICTOS_FORMULE = ["chart", "clip", "spark", "euro"] as const;
export const PICTOS_RAPPORT = ["flag", "calc", "cal", "people", "shield"] as const;

/**
 * Démonstration du premier écran (maquette) : la première question d'aperçu, jamais un calcul. Chaque choix ouvre
 * l'outil réel (`#simulateur`). Aucun résultat chiffré ; la vignette du rapport montre des « x » à la place des valeurs.
 */
export const DEMO = {
  progression: "Aperçu : 1 sur 3",
  q: typo("Combien de factures émettez-vous par mois ?"),
  aide: "Toutes les factures clients, quel que soit le montant.",
  choix: ["Moins de 10", "10 à 30", "30 à 80", "80 à 200", "Plus de 200", "Je ne sais pas"],
  /** Mention visible sous l'aperçu : l'estimation n'est ni une étude, ni un engagement, ni un devis. */
  note: "Une estimation : ni étude, ni engagement, ni devis.",
  /** Écran de fin de la maquette (masqué tant que le parcours n'est pas terminé, comme dans la maquette). */
  fin: {
    titre: "Votre rapport se construit ici",
    lignes: [
      "Vos 5 premières tâches",
      "Temps et argent récupérables",
      "Feuille de route en trois vagues",
    ],
    note: "Une estimation de vos gains, à confirmer par un audit.",
  },
} as const;

/** Vignette du rapport (décorative) : des « x », jamais une valeur. */
export const VIGNETTE = {
  titre: "Votre rapport",
  mention: "nominatif",
  lignes: [
    ["Temps récupérable", "x h par an"],
    ["Argent récupérable", "x € par an"],
  ],
  taches: [
    ["1", "Votre 1re tâche"],
    ["2", "Votre 2e tâche"],
    ["3", "Votre 3e tâche"],
  ],
  vagues: ["Vague 1", "Vague 2", "Vague 3"],
} as const;

/** Phrase de la bande « limites » de la maquette. */
export const PHRASE_LIMITES =
  "Une estimation pour vous orienter\u202f; la Journée IA mesure ensuite vos vrais chiffres.";

const TAUX_MAX = Math.round(Math.max(...AUTOMATABLE_TASKS.map((t) => t.automationRate)) * 100);
const PLAFOND = Math.round(CAPACITY_GUARD_SHARE * 100);
const ETP = ROI_MODEL_CONSTANTS.annualHoursPerFte.toLocaleString("fr-FR");

/** Les quatre grands nombres du modèle : tous LUS dans le modèle. */
export const GRANDS_NOMBRES = [
  { valeur: String(AUTOMATABLE_TASKS.length), legende: "tâches" },
  { valeur: `${ROI_MODEL_CONSTANTS.hoursPerDay} h`, legende: "par jour" },
  { valeur: String(ROI_MODEL_CONSTANTS.workingDaysPerYear), legende: "jours par an" },
  { valeur: `${PLAFOND} %`, legende: "plafond" },
] as const;

/** Les sept hypothèses, une par une (mêmes énoncés que l'ancienne page, constantes lues dans le modèle). */
export const HYPOTHESES = [
  {
    q: `Tâches au référentiel : ${AUTOMATABLE_TASKS.length}`,
    r: "Chaque tâche porte son temps unitaire de référence, la part de ce temps réellement supprimable, son délai de mise en œuvre et la justification de ce taux. Rien n’est agrégé sans être traçable.",
  },
  {
    q: `Part supprimable la plus élevée : ${TAUX_MAX} %`,
    r: "Jamais 100 % : il reste toujours la relecture, la décision et l’envoi. Les tâches qui engagent votre responsabilité plafonnent bien plus bas.",
  },
  {
    q: `Journée de travail : ${ROI_MODEL_CONSTANTS.hoursPerDay} h`,
    r: "Durée légale française : 35 heures hebdomadaires réparties sur 5 jours.",
  },
  {
    q: `Jours ouvrés : ${ROI_MODEL_CONSTANTS.workingDaysPerYear} par an`,
    r: `Hors congés payés et RTT. Les volumes hebdomadaires sont annualisés sur ${ROI_MODEL_CONSTANTS.workingWeeksPerYear} semaines ouvrées.`,
  },
  {
    q: `Équivalent temps plein : ${ETP} h par an`,
    r: "Durée légale annuelle du travail en France. Sert de dénominateur au calcul des équivalents temps plein récupérés.",
  },
  {
    q: "Maturité numérique",
    r: "Vos outils actuels modulent le gain et le délai. Une entreprise encore sur papier récupère moins vite, mais elle peut lancer les mêmes actions immédiates.",
  },
  {
    q: `Plafond de vraisemblance : ${PLAFOND} %`,
    r: `Les tâches du référentiel ne peuvent jamais représenter plus de ${PLAFOND} % de la capacité de votre équipe. Au-delà, l’estimation est réduite : le reste de la journée part dans votre métier, les déplacements et les imprévus.`,
  },
].map((h) => ({ q: typo(h.q), r: typo(h.r) }));

export interface QuestionSimulateur {
  q: string;
  r: string;
  /** Lien ajouté sous la réponse (hors texte JSON-LD). */
  lien?: { href: string; libelle: string };
}

/** Sept questions visibles = FAQPage. Le trio ne sert plus d'exemple ; aucune durée chiffrée de lecture. */
const FAQ_BRUTE: ReadonlyArray<QuestionSimulateur> = [
  {
    q: "Quelles tâches faut-il automatiser en premier ?",
    r: "Celles qui combinent un volume élevé, un temps unitaire significatif et un faible effort de mise en œuvre. Le simulateur les classe pour votre entreprise selon vos volumes réels, en pondérant le gain par l’effort, pas par le gain brut : sinon il recommanderait toujours le chantier le plus lourd.",
  },
  {
    q: "Comment calculer les gains d’une automatisation par l’IA ?",
    r: "Partez de la tâche, pas de la technologie. Comptez son volume annuel, multipliez par le temps qu’elle prend une fois, puis par la part de ce temps réellement supprimable : jamais la totalité. Vous obtenez des heures, convertibles en euros par le coût horaire chargé. C’est l’enchaînement que le simulateur applique, tâche par tâche, avec chaque hypothèse affichée.",
  },
  {
    q: "Combien de temps prend ce simulateur ?",
    r: "Quelques minutes. Le simulateur s’adapte à votre taille : huit questions pour un artisan seul, seize pour un cabinet de quarante personnes. Tout se répond par tranches, en un appui, sans taper un chiffre.",
  },
  {
    q: "Les chiffres du simulateur sont-ils des chiffres réels ?",
    r: "Ce sont des ordres de grandeur produits par un modèle d’estimation dont toutes les hypothèses sont publiées, et dont chaque tâche affiche sa propre justification. Ils ne constituent ni un engagement de résultat, ni un devis, ni un audit. Pour mesurer sur vos tâches réelles, c’est le rôle de la Journée IA.",
    lien: { href: "/journee-ia", libelle: "Voir la Journée IA" },
  },
  {
    q: "Pourquoi le simulateur ne demande-t-il que des tranches ?",
    r: "Parce que personne ne sait de tête s’il émet 34 ou 41 factures par mois, mais tout le monde sait que c’est entre 30 et 80. Une tranche est plus honnête qu’un chiffre précis inventé sur le moment. « Je ne sais pas » est proposé partout : la tâche est alors exclue du total plutôt qu’estimée au jugé.",
  },
  {
    q: "Que contient le rapport final ?",
    r: "Le temps et l’argent récupérables sur l’année avec leur fourchette, vos cinq premières tâches à automatiser, une feuille de route en trois vagues, la ventilation du gain par fonction, et ce qui ne s’automatise pas dans votre entreprise. Le rapport s’ouvre depuis un lien que vous pouvez transmettre à votre associé ou à votre expert-comptable.",
  },
  {
    q: "Mes réponses sont-elles enregistrées ?",
    r: "Non. Les questions et le calcul se déroulent entièrement dans votre navigateur : aucune réponse n’est transmise tant que vous ne demandez pas explicitement à recevoir le rapport par e-mail. Le rapport complet reste visible à l’écran sans rien saisir.",
    lien: { href: "/politique-confidentialite", libelle: "Politique de confidentialité" },
  },
];
export const FAQ: ReadonlyArray<QuestionSimulateur> = FAQ_BRUTE.map((x) => ({
  ...x,
  q: typo(x.q),
  r: typo(x.r),
}));
/** Les trois premières restent visibles ; les autres s'ouvrent sous « Voir les 4 autres questions ». */
export const FAQ_D_EMBLEE = 3;

export const ENSUITE = [
  {
    href: "/journee-ia",
    titre: "La Journée IA",
    detail: "Mesurer dans votre entreprise, sur vos tâches",
  },
  {
    href: "/guide-ia",
    titre: "Le Guide IA entreprise",
    detail: "Le retour sur investissement, p. 28 à 33",
  },
  { href: "/faq", titre: "Les questions fréquentes", detail: "Coût, données, mise en place" },
] as const;

export const APPEL_FINAL = {
  titre: { avant: "Une tâche à ", accent: "chiffrer", apres: " avec nous ?" },
  /** Le premier contact est LU dans `offre.ts` (jamais retapé, jamais de durée). */
  appui: `${PREMIER_CONTACT.charAt(0).toUpperCase()}${PREMIER_CONTACT.slice(1)}.`,
  contact: "Une question ? Nous écrire",
} as const;
