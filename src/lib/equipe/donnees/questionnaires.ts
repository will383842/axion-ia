/**
 * Questionnaires v1 des fiches collaborateurs : questions communes + questions propres à chaque catégorie,
 * et schémas Zod stricts (longueurs bornées, aucun HTML, URL https seulement, LinkedIn limité à linkedin.com).
 *
 * Une version publiée n'est jamais modifiée : on ajoute `v2`. Chaque question dit si elle compte pour la
 * règle d'indexation (`indexabilite`), pour que la personne sache pourquoi la remplir.
 * Aucune question ne demande de montant, de commission, de prix, de nom de famille ni d'adresse.
 */
import { z } from "zod";
import type { TeamCategory } from "./categories";

export const QUESTIONNAIRE_VERSION_COURANTE = "v1";

export type QuestionIndexabilite = "exemple" | "parcours";

/** Groupes d'écran de « Ma page » (questionnaire v2). */
export type GroupeMaPage =
  | "photo"
  | "vous"
  | "presentation"
  | "parcours"
  | "secteurs"
  | "ia"
  | "region"
  | "terrain"
  | "pour_finir";

/** Sections de la page publique d'un collaborateur : une section = une ou plusieurs questions. */
export type SectionPage =
  | "intitule"
  | "presentation"
  | "parcours"
  | "secteurs"
  | "chemin_ia"
  | "pourquoi_axion"
  | "zone"
  | "region_aime"
  | "terrain";

export interface Question {
  readonly id: string;
  readonly libelle: string;
  readonly obligatoire: boolean;
  readonly max: number;
  /** Phrase de terrain : citée mot pour mot, jamais réécrite. */
  readonly terrain?: boolean;
  /** Compte pour l'élément « exemple concret » ou « parcours » de la règle d'indexation. */
  readonly indexabilite?: QuestionIndexabilite;
  /** Questionnaire v2 : aide affichée sous le champ. */
  readonly aide?: string;
  /** Questionnaire v2 : exemple de bonne réponse. */
  readonly exemple?: string;
  /** Questionnaire v2 : ce qu'il vaut mieux éviter d'écrire. */
  readonly aEviter?: string;
  /** Questionnaire v2 : groupe d'écran. */
  readonly groupe?: GroupeMaPage;
  /** Questionnaire v2 : longueur minimale d'une réponse nécessaire. */
  readonly min?: number;
  /** Questionnaire v2 : section de la page publique alimentée par la question. */
  readonly section?: SectionPage;
}

const q = (
  id: string,
  libelle: string,
  obligatoire: boolean,
  options: Partial<
    Pick<
      Question,
      | "max"
      | "terrain"
      | "indexabilite"
      | "aide"
      | "exemple"
      | "aEviter"
      | "groupe"
      | "min"
      | "section"
    >
  > = {},
): Question => ({ id, libelle, obligatoire, max: options.max ?? 600, ...options });

export const QUESTIONS_COMMUNES_V1 = {
  presentationMin: 300,
  presentationMax: 800,
  libelles: {
    prenom: "Votre prénom, tel que vous voulez le voir affiché",
    lieu: "Votre ville ou votre département (jamais d'adresse)",
    intitule: "Votre rôle en une phrase simple",
    presentation: "Présentez-vous (300 à 800 caractères)",
    apport: "Ce que vous apportez concrètement aux dirigeants, avec un exemple",
    langues: "Langues parlées",
    linkedin: "Votre profil LinkedIn (facultatif)",
    souhaitCarte: "Je souhaite apparaître sur la carte",
  },
} as const;

const QUESTIONS_CATEGORIE_V1: Record<TeamCategory, readonly Question[]> = {
  direction: [
    q("perimetre", "Votre périmètre de responsabilité", true),
    q("parcours_etapes", "Votre parcours en trois étapes clés", true, { indexabilite: "parcours" }),
    q("decisions_clients", "Les décisions que vous prenez pour les clients", true, {
      indexabilite: "exemple",
    }),
    q("chemin_ia", "Ce qui vous a amené à l'IA", false),
  ],
  apporteur: [
    q(
      "metier_precedent",
      "Le métier que vous exercez ou avez exercé avant (secteur, durée)",
      true,
      {
        indexabilite: "parcours",
      },
    ),
    q(
      "entreprises_connues",
      "Les types d'entreprises que vous connaissez le mieux (secteurs, tailles)",
      true,
    ),
    q("pourquoi_axion", "Pourquoi présentez-vous Axion IA aux dirigeants ?", true),
    q("premier_echange", "Comment se passe un premier échange avec vous, concrètement ?", true, {
      indexabilite: "exemple",
    }),
    q("promesse", "Ce que vous promettez à un dirigeant que vous rencontrez", true),
    q(
      "terrain_phrase",
      "Quelle phrase entendez-vous le plus souvent chez les dirigeants quand vous parlez d'IA ?",
      false,
      {
        terrain: true,
      },
    ),
    q(
      "terrain_temps_perdu",
      "Quelle tâche voyez-vous le plus souvent faire perdre du temps aux entreprises ?",
      false,
      {
        terrain: true,
      },
    ),
    q(
      "terrain_comprendre",
      "Qu'aimeriez-vous qu'un dirigeant comprenne en une phrase sur l'IA ?",
      false,
      {
        terrain: true,
      },
    ),
    q(
      "reseaux",
      "Associations, clubs ou réseaux d'entreprises dont vous faites partie (facultatif)",
      false,
    ),
  ],
  developpeur: [
    q(
      "construit",
      "Ce que vous construisez pour les entreprises clientes, en mots de tous les jours",
      true,
    ),
    q(
      "technologies",
      "Les technologies que vous maîtrisez vraiment (langages, outils d'IA, bases de données)",
      true,
    ),
    q("experiences", "Vos expériences avant Axion IA (postes, durées)", false, {
      indexabilite: "parcours",
    }),
    q(
      "diplomes",
      "Diplômes et certifications réellement obtenus (intitulé, organisme, année)",
      false,
      {
        indexabilite: "parcours",
      },
    ),
    q(
      "protection_donnees",
      "Comment vous protégez les données d'une entreprise quand vous travaillez sur ses outils",
      true,
    ),
    q("projet_fier", "Un type de projet dont vous êtes fier, sans nom de client", true, {
      indexabilite: "exemple",
    }),
    q(
      "expliquer",
      "Comment vous expliquez votre travail à un dirigeant qui n'est pas technicien",
      false,
    ),
    q(
      "terrain_erreur",
      "L'erreur la plus fréquente quand une entreprise installe un outil d'IA",
      false,
      {
        terrain: true,
      },
    ),
    q(
      "terrain_surmesure",
      "Ce qu'un outil sur mesure change par rapport à un logiciel acheté sur étagère",
      false,
      {
        terrain: true,
      },
    ),
    q(
      "terrain_automatiser",
      "La tâche que vous automatiseriez en premier dans n'importe quelle PME, et pourquoi",
      false,
      {
        terrain: true,
      },
    ),
    q("publications", "Articles, conférences ou projets publics (liens, facultatif)", false),
  ],
  specialiste_ia: [
    q("formations", "Les formations ou accompagnements que vous animez (intitulés simples)", true),
    q("secteurs", "Les métiers et secteurs que vous connaissez le mieux", true),
    q("parcours", "Votre parcours avant Axion IA (postes, durées, secteurs)", false, {
      indexabilite: "parcours",
    }),
    q(
      "diplomes",
      "Diplômes, certifications ou attestations réellement obtenus (intitulé, organisme, année)",
      false,
      {
        indexabilite: "parcours",
      },
    ),
    q("deroule_seance", "Comment se déroule une séance avec vous, du début à la fin", true, {
      indexabilite: "exemple",
    }),
    q(
      "dossiers_participants",
      "Comment vous faites travailler les participants sur leurs propres dossiers",
      false,
    ),
    q("apres_seance", "Ce qu'un participant sait faire en sortant, dès le lendemain", false),
    q("rassurer", "Comment vous rassurez quelqu'un qui a peur de l'IA", false),
    q("terrain_question", "La question qu'on vous pose le plus souvent en formation", false, {
      terrain: true,
    }),
    q(
      "terrain_compris",
      "Le moment où vous voyez qu'une équipe a compris : que se passe-t-il ?",
      false,
      {
        terrain: true,
      },
    ),
    q(
      "terrain_conseil",
      "Le conseil que vous donneriez à un dirigeant qui veut former ses équipes à l'IA",
      false,
      {
        terrain: true,
      },
    ),
  ],
  partenaire: [
    q(
      "structure",
      "Votre structure et son métier en une phrase (le nom n'est affiché qu'avec votre accord)",
      true,
    ),
    q("apport", "Ce que vous apportez de complémentaire aux missions d'Axion IA", true),
    q(
      "collaboration",
      "Depuis quand et comment vous travaillez avec l'équipe Axion IA (qui fait quoi)",
      true,
    ),
    q("secteurs", "Les secteurs ou types d'entreprises que vous connaissez le mieux", false),
    q(
      "references",
      "Vos références publiques ou certifications réellement obtenues (facultatif)",
      false,
      {
        indexabilite: "parcours",
      },
    ),
    q(
      "donnees_clients",
      "Avez-vous accès aux données des entreprises clientes ? Si oui, avec quelles protections ?",
      true,
    ),
    q("interlocuteur", "Qui est l'interlocuteur du client pendant une mission commune ?", false),
    q(
      "terrain_probleme",
      "Le problème que vous résolvez le plus souvent pour les entreprises",
      true,
      {
        indexabilite: "exemple",
      },
    ),
    q(
      "terrain_reussite",
      "Ce qui fait réussir un projet d'IA dans une PME, selon votre expérience",
      false,
      {
        terrain: true,
      },
    ),
    q("terrain_hesitation", "Ce que vous diriez à un dirigeant qui hésite à se lancer", false, {
      terrain: true,
    }),
  ],
  autres: [],
};

export interface Questionnaire {
  readonly version: string;
  readonly categorie: TeamCategory;
  readonly questions: readonly Question[];
}

// ─── Questionnaire v2 « Ma page » (apporteur) ───────────────────────────────────

/**
 * SOURCE UNIQUE des longueurs minimales de la saisie v2 : le schéma Zod (serveur), le compteur « Encore N caractères »
 * du formulaire, les messages d'erreur et le V10 les lisent ici, jamais recopiées. Elles sont courtes
 * exprès : la personne donne la matière, ses agents IA la mettent en forme. Le minimum du texte
 * RÉDIGÉ (publié) est une autre borne : `PRESENTATION_MIN_CARACTERES` de `examen/bornes.ts`.
 */
export const MINIMUMS_MA_PAGE_V2 = {
  presentation: 40,
  chemin_ia: 30,
  pourquoi_axion: 20,
  parcours: 10,
} as const;

type OptionsV2 = Partial<
  Pick<Question, "max" | "min" | "terrain" | "indexabilite" | "section" | "obligatoire">
>;

/** Une question v2 : les textes (libellé, aide, exemple, « à éviter ») sont posés tels quels. */
const qv2 = (
  id: string,
  groupe: GroupeMaPage,
  libelle: string,
  textes: { aide?: string; exemple?: string; aEviter?: string },
  o: OptionsV2 = {},
): Question => {
  const { obligatoire = false, max = 600, ...reste } = o;
  return { id, libelle, obligatoire, max, groupe, ...textes, ...reste };
};

const AIDE_PERIODE = "L'année de début et de fin, ou « depuis ».";

function etapeV2(n: 1 | 2 | 3 | 4): Question[] {
  const requise = n === 1;
  return [
    qv2(
      `etape_${n}_periode`,
      "parcours",
      "Période",
      { aide: AIDE_PERIODE, exemple: "2009 – 2024", aEviter: "Longtemps" },
      { max: 30, obligatoire: requise, section: "parcours" },
    ),
    qv2(
      `etape_${n}_texte`,
      "parcours",
      "Ce que vous faisiez, et où",
      {
        exemple: "Cheffe d'agence dans le négoce de matériaux, à Vénissieux",
        aEviter: "Plein de choses dans le commerce",
      },
      {
        max: 160,
        obligatoire: requise,
        ...(requise ? { min: PARCOURS_MIN_V2 } : {}),
        indexabilite: "parcours",
        section: "parcours",
      },
    ),
  ];
}

/**
 * Les 36 secteurs proposés (cases à cocher, de 2 à 5). Le libellé est la valeur enregistrée : lisible tel quel
 * par les lecteurs en aval. Le dernier, « Autre », s'accompagne d'une précision libre (`secteur_autre`).
 */
export const SECTEURS_CHOIX_V2: readonly string[] = [
  "Bâtiment et travaux publics",
  "Artisanat du bâtiment (plomberie, électricité, menuiserie)",
  "Immobilier et agences",
  "Architecture et bureaux d'études",
  "Industrie et fabrication",
  "Agroalimentaire",
  "Agriculture, viticulture et pêche",
  "Commerce de détail",
  "Commerce de gros et négoce",
  "E-commerce et vente à distance",
  "Hôtellerie",
  "Restauration et métiers de bouche",
  "Tourisme et loisirs",
  "Transport et logistique",
  "Automobile et garages",
  "Énergie et environnement",
  "Santé : cabinets médicaux et paramédicaux",
  "Pharmacie et optique",
  "Services à la personne et aide à domicile",
  "Établissements médico-sociaux",
  "Droit : avocats, notaires, huissiers",
  "Comptabilité, expertise comptable et finance",
  "Assurance et banque",
  "Conseil et services aux entreprises",
  "Ressources humaines et recrutement",
  "Marketing, communication et publicité",
  "Informatique et numérique",
  "Formation et enseignement",
  "Associations et économie sociale",
  "Collectivités locales et administrations",
  "Sport et bien-être",
  "Beauté et coiffure",
  "Culture, médias et édition",
  "Artisanat d'art et métiers d'art",
  "Nettoyage, sécurité et services généraux",
  "Autre",
];
export const SECTEURS_MIN_V2 = 2;
export const SECTEURS_MAX_V2 = 5;
const SEPARATEUR_SECTEURS = " ; ";

/** Les secteurs cochés (valeur enregistrée de `secteurs_choix`), dans l'ordre de la liste, sans doublon. */
export function secteursCoches(valeur: string | undefined): string[] {
  const voulus = new Set((valeur ?? "").split(SEPARATEUR_SECTEURS).map((v) => v.trim()));
  return SECTEURS_CHOIX_V2.filter((s) => voulus.has(s));
}

/** Valeur enregistrée pour les cases cochées (les libellés inconnus sont écartés). */
export function joindreSecteurs(coches: readonly string[]): string {
  return secteursCoches(coches.join(SEPARATEUR_SECTEURS)).join(SEPARATEUR_SECTEURS);
}

/** Nom affiché d'un secteur coché : « Autre » prend la précision de la personne. */
function nomDuSecteur(secteur: string, autre: string | undefined): string {
  return secteur === "Autre" ? (autre ?? "").trim() : secteur;
}

/**
 * Remplit `secteur_1..5_nom` depuis les cases cochées (tous, dans l'ordre de la liste) : tout ce
 * qui lit déjà `secteur_N_nom` continue de fonctionner. Sans case cochée, les anciennes réponses libres sont
 * gardées telles quelles.
 */
export function deriverSecteurs(reponses: Record<string, string>): Record<string, string> {
  const coches = secteursCoches(reponses["secteurs_choix"]);
  if (coches.length === 0) return reponses;
  const sortie = { ...reponses };
  // « Autre » décoché : la précision n'a plus lieu d'être.
  if (!coches.includes("Autre")) delete sortie["secteur_autre"];
  for (let n = 1; n <= 5; n += 1) {
    const s = coches[n - 1];
    const nom = s ? nomDuSecteur(s, sortie["secteur_autre"]) : "";
    if (nom) sortie[`secteur_${n}_nom`] = nom;
    else delete sortie[`secteur_${n}_nom`];
  }
  return sortie;
}

/**
 * Réponses à CLIQUER (facultatives, listes fermées de 8 choix au plus, écrites par nous : aucune donnée libre n'y passe).
 * Rangées dans `categoryAnswers` comme `secteurs_choix` (libellés séparés par « ; »), sans migration.
 * Elles ne portent aucune `section` : rien n'est publié tel quel, et le rédacteur ne les reçoit pas encore (lot 2b).
 */
export const CHOIX_FERMES_V2: Readonly<Record<string, readonly string[]>> = {
  types_entreprises: [
    "Artisans",
    "Commerçants",
    "Professions libérales",
    "TPE et PME",
    "Associations",
    "Collectivités",
    "Exploitations agricoles",
    "Start-up",
  ],
  qualites: [
    "À l'écoute",
    "Patient(e)",
    "Direct(e)",
    "Pédagogue",
    "Rigoureux(se)",
    "Chaleureux(se)",
    "Persévérant(e)",
    "Curieux(se)",
  ],
  facon_travailler: [
    "Rendez-vous sur place",
    "Visio",
    "Téléphone",
    "Autour d'un café",
    "Par e-mail",
    "Salons et événements",
  ],
};

/** Les choix cochés d'une liste fermée, dans l'ordre de la liste, sans doublon ; les libellés inconnus sont écartés. */
export function choixCoches(liste: readonly string[], valeur: string | undefined): string[] {
  const voulus = new Set((valeur ?? "").split(SEPARATEUR_SECTEURS).map((v) => v.trim()));
  return liste.filter((c) => voulus.has(c));
}

/** Valeur enregistrée pour les puces cochées d'une liste fermée. */
export function joindreChoix(liste: readonly string[], coches: readonly string[]): string {
  return choixCoches(liste, coches.join(SEPARATEUR_SECTEURS)).join(SEPARATEUR_SECTEURS);
}

/** Vrai si chaque libellé d'une valeur enregistrée appartient à la liste fermée. */
function choixValides(liste: readonly string[], valeur: string): boolean {
  const morceaux = valeur
    .split(SEPARATEUR_SECTEURS)
    .map((v) => v.trim())
    .filter(Boolean);
  return morceaux.every((m) => liste.includes(m));
}

function secteurV2(n: 1 | 2 | 3): Question[] {
  const requis = n === 1;
  return [
    // Le nom n'est plus saisi : il vient des cases cochées (`deriverSecteurs`). Ancien champ libre gardé pour les brouillons.
    qv2(`secteur_${n}_nom`, "secteurs", "Secteur", {}, { max: 60, section: "secteurs" }),
    qv2(
      `secteur_${n}_phrase`,
      "secteurs",
      "Ce que vous en connaissez, en une ou deux phrases",
      {
        aide: "Ce que vous avez vu de leur quotidien, sans nom d'entreprise ni de personne.",
        exemple:
          "Je connais leurs journées : chantier le matin, devis le soir. Beaucoup me disent manquer de temps pour répondre aux appels d'offres.",
        aEviter: "Je peux leur faire gagner beaucoup d'argent.",
      },
      { max: 240, obligatoire: requis, indexabilite: "exemple", section: "secteurs" },
    ),
  ];
}

/** Longueur minimale de la saisie de l'étape 1 (le texte publié, lui, reste jugé par `indexabilite.ts`). */
const PARCOURS_MIN_V2 = MINIMUMS_MA_PAGE_V2.parcours;

/** Titres et aides des groupes d'écran de « Ma page » (lus par B2b). */
export const GROUPES_MA_PAGE_V2: Record<GroupeMaPage, { titre: string; aide?: string }> = {
  photo: { titre: "Votre photo" },
  vous: { titre: "Vous" },
  presentation: { titre: "Votre présentation" },
  parcours: {
    titre: "Votre parcours, en une à quatre étapes datées",
    aide: "Vos métiers ou expériences d'avant, du plus ancien au plus récent. Une étape suffit pour publier.",
  },
  secteurs: {
    titre: "Les secteurs que vous connaissez le mieux (de 2 à 5)",
    aide: "Cochez de 2 à 5 secteurs. Puis dites en une ou deux phrases ce que vous connaissez des trois premiers de la liste, dans l'ordre de la liste (au moins le premier). Tous les secteurs cochés apparaissent sur votre page.",
  },
  ia: { titre: "L'IA et Axion-IA.com" },
  region: { titre: "Votre région" },
  terrain: { titre: "Ce que vous entendez sur le terrain (facultatif)" },
  pour_finir: { titre: "Pour finir (facultatif)" },
};

export const VERSION_MA_PAGE = "v2";

/** Les questions communes de la v2 (apporteur), dans l'ordre de la page. */
export const QUESTIONS_COMMUNES_APPORTEUR_V2: readonly Question[] = [
  qv2(
    "prenom",
    "vous",
    "Votre prénom, tel que vous voulez le voir sur votre page",
    {
      aide: "Votre prénom seulement : votre nom de famille n'apparaît jamais.",
      exemple: "Camille",
      aEviter: "Camille Martin (le nom de famille n'est jamais publié)",
    },
    { max: 80, obligatoire: true },
  ),
  qv2(
    "presenteeComme",
    "vous",
    "Êtes-vous une femme ou un homme ?",
    {
      aide: "Ce choix sert à accorder les phrases de votre page et à choisir ses couleurs.",
    },
    { max: 12, obligatoire: true },
  ),
  qv2(
    "lieu",
    "vous",
    "Votre ville ou votre département",
    {
      aide: "Jamais d'adresse ni de numéro de rue.",
      exemple: "Lyon",
      aEviter: "12 rue de la République, Lyon",
    },
    { max: 120, obligatoire: true },
  ),
  qv2(
    "intitule",
    "vous",
    "Une phrase pour vous présenter",
    {
      aide: "Elle apparaît sous votre prénom dans la liste des collaborateurs et sur la carte.",
      exemple:
        "Ancienne cheffe d'agence dans le bâtiment, je fais connaître Axion-IA.com aux dirigeants du Rhône.",
      aEviter: "La meilleure experte IA de Lyon, résultats garantis.",
    },
    { max: 120, obligatoire: true, section: "intitule" },
  ),
  qv2(
    "presentation",
    "presentation",
    "Quelques mots suffisent : nos agents IA s'occupent de la mise en forme",
    {
      aide: "Écrivez comme vous parleriez à un dirigeant que vous rencontrez : qui vous êtes, ce que vous avez fait, ce qui vous plaît.",
      exemple:
        "J'ai passé quinze ans dans le négoce de matériaux, d'abord au comptoir puis comme cheffe d'agence. J'y ai vu des artisans et des dirigeants de PME perdre des soirées entières sur leurs devis et leurs relances. Depuis 2026, je leur fais connaître Axion-IA.com, une start-up française qui aide les entreprises à se servir de l'IA au quotidien. J'aime les échanges simples, autour d'un café, où l'on part de ce qui coince vraiment dans la journée.",
      aEviter:
        "Experte en intelligence artificielle, je vous garantis 30 % de temps gagné dès le premier mois.",
    },
    {
      max: 800,
      min: MINIMUMS_MA_PAGE_V2.presentation,
      obligatoire: true,
      section: "presentation",
    },
  ),
  qv2(
    "langues",
    "pour_finir",
    "Les langues que vous parlez, en plus du français (séparées par une virgule)",
    { exemple: "anglais, italien", aEviter: "anglais niveau C2, certificat n° …" },
    { max: 200, section: "presentation" },
  ),
];

/** Les autres questions de la v2 (apporteur) : jamais une question commune (schéma strict). */
export const QUESTIONS_APPORTEUR_V2: readonly Question[] = [
  ...etapeV2(1),
  ...etapeV2(2),
  ...etapeV2(3),
  ...etapeV2(4),
  qv2(
    "secteurs_choix",
    "secteurs",
    "Vos secteurs (de 2 à 5)",
    { aide: "Cochez au moins 2 secteurs, et 5 au plus." },
    { max: 400, section: "secteurs" },
  ),
  qv2(
    "secteur_autre",
    "secteurs",
    "Si vous avez coché « Autre », précisez le secteur",
    { exemple: "Location de matériel événementiel" },
    { max: 40, section: "secteurs" },
  ),
  ...secteurV2(1),
  ...secteurV2(2),
  ...secteurV2(3),
  qv2("secteur_4_nom", "secteurs", "Secteur", {}, { max: 60, section: "secteurs" }),
  qv2("secteur_5_nom", "secteurs", "Secteur", {}, { max: 60, section: "secteurs" }),
  qv2(
    "types_entreprises",
    "presentation",
    "Les entreprises que vous côtoyez le plus",
    { aide: "Touchez ce qui vous correspond, ou passez." },
    { max: 400 },
  ),
  qv2(
    "qualites",
    "presentation",
    "Ce qui vous décrit le mieux",
    { aide: "Touchez ce qui vous correspond, ou passez." },
    { max: 400 },
  ),
  qv2(
    "facon_travailler",
    "presentation",
    "Votre façon de rencontrer les dirigeants",
    { aide: "Touchez ce qui vous correspond, ou passez." },
    { max: 400 },
  ),
  qv2(
    "chemin_ia",
    "ia",
    "Ce qui vous a amené(e) à vous intéresser à l'IA",
    {
      aide: "Un moment, une rencontre, un problème que vous avez vu : quelques phrases suffisent.",
      exemple:
        "En 2025, j'ai vu un client artisan préparer en dix minutes un devis qui lui prenait une soirée, avec un outil d'IA qu'il avait appris à utiliser. Je me suis dit que beaucoup d'entreprises autour de moi passaient à côté, simplement parce que personne ne leur avait montré par où commencer.",
      aEviter: "L'IA, c'est l'avenir, tout le monde va s'y mettre.",
    },
    {
      max: 600,
      min: MINIMUMS_MA_PAGE_V2.chemin_ia,
      obligatoire: true,
      indexabilite: "exemple",
      section: "chemin_ia",
    },
  ),
  qv2(
    "pourquoi_axion",
    "ia",
    "Pourquoi avez-vous choisi de travailler avec Axion-IA.com ?",
    {
      aide: "Ce qui vous a convaincu(e), avec vos mots. Cette réponse donne son titre à une partie de votre page : « Pourquoi {Prénom} a choisi de travailler avec Axion-IA.com ».",
      exemple:
        "Parce que j'ai rencontré l'équipe et que j'ai aimé sa façon de parler simplement de l'IA. Je sais à qui je présente les dirigeants que je connais, et c'est important pour moi.",
      aEviter:
        "Parce que c'est la meilleure entreprise d'IA de France et que ses prix sont imbattables.",
    },
    {
      max: 600,
      min: MINIMUMS_MA_PAGE_V2.pourquoi_axion,
      obligatoire: true,
      section: "pourquoi_axion",
    },
  ),
  qv2(
    "region_aime",
    "region",
    "Ce que vous aimez dans votre région",
    {
      aide: "Un lieu, une habitude, une façon de travailler : ce qui vous attache à votre coin.",
      exemple:
        "Les Monts du Lyonnais le week-end, et ce tissu de petites entreprises familiales où tout le monde se connaît.",
      aEviter: "La région est très bien.",
    },
    { max: 400, section: "region_aime" },
  ),
  qv2(
    "zone",
    "region",
    "Où intervenez-vous habituellement ? (vous pouvez le changer quand vous voulez)",
    {
      aide: "Les villes ou le coin où vous rencontrez des dirigeants. Ce n'est pas un secteur réservé : vous restez libre d'aller où vous voulez.",
      exemple: "Lyon, l'Est lyonnais et le Nord-Isère",
      aEviter: "Toute la France",
    },
    { max: 200, section: "zone" },
  ),
  qv2(
    "terrain_phrase",
    "terrain",
    "Quelle phrase entendez-vous le plus souvent chez les dirigeants quand vous parlez d'IA ?",
    {
      aide: "Rapportée mot pour mot, sans nom.",
      exemple: "« L'IA, c'est pour les grandes entreprises, pas pour nous. »",
      aEviter: "M. Durand, de la société X, m'a dit…",
    },
    { max: 600, terrain: true, section: "terrain" },
  ),
  qv2(
    "terrain_temps_perdu",
    "terrain",
    "Quelle tâche voyez-vous le plus souvent faire perdre du temps aux entreprises ?",
    {
      exemple: "Recopier les mêmes informations d'un devis à une facture, puis dans un tableau.",
      aEviter: "Tout.",
    },
    { max: 600, terrain: true, section: "terrain" },
  ),
  qv2(
    "terrain_comprendre",
    "terrain",
    "Qu'aimeriez-vous qu'un dirigeant comprenne en une phrase sur l'IA ?",
    {
      exemple: "Qu'on peut commencer petit, sur une tâche qui agace tout le monde.",
      aEviter: "Que l'IA va remplacer tout le monde.",
    },
    { max: 600, terrain: true, section: "terrain" },
  ),
  qv2(
    "reseaux",
    "pour_finir",
    "Associations, clubs ou réseaux d'entreprises dont vous faites partie",
    {
      aide: "Seulement ceux dont vous faites partie aujourd'hui.",
      exemple: "Club des entrepreneurs de l'Ouest lyonnais",
      aEviter: "Un club que vous avez quitté",
    },
    { max: 300, section: "presentation" },
  ),
];

/** Identifiants des deux tableaux dans l'ordre de l'écran « Ma page » v2. */
export const ORDRE_AFFICHAGE_MA_PAGE_V2: readonly string[] = [
  "prenom",
  "presenteeComme",
  "lieu",
  "intitule",
  "presentation",
  "qualites",
  "facon_travailler",
  "types_entreprises",
  "etape_1_periode",
  "etape_1_texte",
  "etape_2_periode",
  "etape_2_texte",
  "etape_3_periode",
  "etape_3_texte",
  "etape_4_periode",
  "etape_4_texte",
  "secteurs_choix",
  "secteur_autre",
  "secteur_1_nom",
  "secteur_1_phrase",
  "secteur_2_nom",
  "secteur_2_phrase",
  "secteur_3_nom",
  "secteur_3_phrase",
  "secteur_4_nom",
  "secteur_5_nom",
  "chemin_ia",
  "pourquoi_axion",
  "region_aime",
  "zone",
  "terrain_phrase",
  "terrain_temps_perdu",
  "terrain_comprendre",
  "langues",
  "reseaux",
];

export const CASE_AFFICHER_VILLE_V2 = {
  libelle: "Afficher ma ville sur la page (sinon, seul mon département apparaît)",
  aide: "Avec votre prénom, une petite ville peut suffire à vous reconnaître : c'est vous qui choisissez.",
} as const;

function questionnairesV1(categorie: TeamCategory): Record<string, Questionnaire> {
  return { v1: { version: "v1", categorie, questions: QUESTIONS_CATEGORIE_V1[categorie] } };
}

export const QUESTIONNAIRES: Record<TeamCategory, Record<string, Questionnaire>> = {
  direction: questionnairesV1("direction"),
  apporteur: {
    ...questionnairesV1("apporteur"),
    v2: { version: "v2", categorie: "apporteur", questions: QUESTIONS_APPORTEUR_V2 },
  },
  developpeur: questionnairesV1("developpeur"),
  specialiste_ia: questionnairesV1("specialiste_ia"),
  partenaire: questionnairesV1("partenaire"),
  autres: questionnairesV1("autres"),
};

/** Le questionnaire d'une catégorie et d'une version, ou `null` si la version est inconnue. */
export function getQuestionnaire(categorie: TeamCategory, version: string): Questionnaire | null {
  const versions = QUESTIONNAIRES[categorie];
  return Object.hasOwn(versions, version) ? versions[version]! : null;
}

// ─── Schémas Zod ────────────────────────────────────────────────────────────────

/** Texte brut : pas de balise HTML, pas de caractère de contrôle (sauf retour à la ligne). */
export const SANS_HTML = /^[^<>]*$/;
export const SANS_CONTROLE =
  /^[^\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]*$/;

function texte(min: number, max: number) {
  return z
    .string()
    .trim()
    .min(min)
    .max(max)
    .regex(SANS_HTML, "Pas de balise HTML")
    .regex(SANS_CONTROLE, "Caractère non autorisé");
}

/** Profil LinkedIn : https, hôte linkedin.com (ou `xx.linkedin.com`), sans port, chemin /in/… ou /company/…, ni requête ni fragment. */
function urlLinkedin() {
  return z
    .string()
    .trim()
    .max(512)
    .transform((v, ctx) => {
      try {
        const u = new URL(v);
        const hoteOk = /^((www|[a-z]{2})\.)?linkedin\.com$/.test(u.hostname);
        const ok =
          u.protocol === "https:" &&
          hoteOk &&
          u.username === "" &&
          u.password === "" &&
          u.port === "" &&
          u.search === "" &&
          u.hash === "" &&
          /^\/(in|company)\/[A-Za-z0-9_%-]+\/?$/.test(u.pathname);
        if (ok) return u.href;
      } catch {
        /* adresse illisible : refusée ci-dessous */
      }
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Adresse LinkedIn https valide requise",
      });
      return z.NEVER;
    });
}

/** Un seul mot (trait d'union et apostrophe permis) : le nom de famille ne passe pas. */
const PRENOM = /^[\p{L}][\p{L}'-]*$/u;
/** Lieu : ni adresse ni numéro de rue (les chiffres sont refusés ; le département se choisit en liste côté console). */
const SANS_CHIFFRE = /^[^0-9]*$/;

export const schemaCommunV1 = z
  .object({
    prenom: texte(1, 80).regex(PRENOM, "Prénom seul : un mot, sans chiffre"),
    lieu: texte(1, 120).regex(SANS_CHIFFRE, "Ville ou département, jamais d'adresse"),
    intitule: texte(1, 120),
    presentation: texte(
      QUESTIONS_COMMUNES_V1.presentationMin,
      QUESTIONS_COMMUNES_V1.presentationMax,
    ),
    apport: texte(1, 800),
    langues: z.array(texte(1, 40)).max(8).default([]),
    linkedin: urlLinkedin().optional(),
    souhaitCarte: z.boolean().default(false),
  })
  .strict();

/** Les trois accords sont séparés. Sans accord de publication, il n'y a pas de réponse à enregistrer. */
export const schemaConsentementsV1 = z
  .object({
    publication: z.literal(true),
    photo: z.boolean(),
    linkedin: z.boolean(),
  })
  .strict();

// ─── Schémas et règles de la v2 « Ma page » (apporteur) ─────────────────────────

export const schemaCommunApporteurV2 = z
  .object({
    prenom: texte(1, 80).regex(PRENOM, "Prénom seul : un mot, sans chiffre"),
    presenteeComme: z.enum(["collaboratrice", "collaborateur"]),
    lieu: texte(1, 120).regex(SANS_CHIFFRE, "Ville ou département, jamais d'adresse"),
    intitule: texte(1, 120),
    presentation: texte(MINIMUMS_MA_PAGE_V2.presentation, 800),
    langues: z.array(texte(1, 40)).max(8).default([]),
  })
  .strict();

/** Accord de publication seul : pas de LinkedIn proposé en v2. */
export const schemaConsentementsApporteurV2 = z
  .object({
    publication: z.literal(true),
    photo: z.boolean(),
    linkedin: z.literal(false),
  })
  .strict();

const estRemplie = (v: unknown): boolean => typeof v === "string" && v.trim() !== "";

/**
 * Règles de groupe de la v2, en CODES d'erreur : une étape (1 à 4) = période + texte, les deux
 * remplis ou les deux vides, l'étape 1 est nécessaire ; un secteur (1 à 3) = nom + phrase, idem.
 */
export function controlerGroupesV2(categorie: Record<string, string | undefined>): string[] {
  const codes: string[] = [];
  const groupe = (prefixe: string, n: number, champs: [string, string], code: string) => {
    for (let i = 1; i <= n; i += 1) {
      const a = estRemplie(categorie[`${prefixe}_${i}_${champs[0]}`]);
      const b = estRemplie(categorie[`${prefixe}_${i}_${champs[1]}`]);
      const incomplet = (i === 1 && !(a && b)) || a !== b;
      if (incomplet && !codes.includes(code)) codes.push(code);
    }
  };
  groupe("etape", 4, ["periode", "texte"], "etape");
  // Secteur 1 : nom + phrase nécessaires. Secteurs 2 et 3 : la phrase est facultative (le nom vient des cases).
  const nom1 = estRemplie(categorie["secteur_1_nom"]);
  const phrase1 = estRemplie(categorie["secteur_1_phrase"]);
  if (!(nom1 && phrase1)) codes.push("secteur");
  if (!codes.includes("secteur")) {
    const coches = secteursCoches(categorie["secteurs_choix"]);
    const ancien = estRemplie(categorie["secteur_1_nom"]) && coches.length === 0;
    // Anciennes réponses libres (sans case cochée) : tolérées. Sinon, de 2 à 5 secteurs.
    if (coches.includes("Autre") && !estRemplie(categorie["secteur_autre"])) {
      codes.push("secteur_autre");
    }
    if (!ancien && (coches.length < SECTEURS_MIN_V2 || coches.length > SECTEURS_MAX_V2)) {
      codes.push("secteurs_nombre");
    }
  }
  return codes;
}

function schemaCategorie(questions: readonly Question[]) {
  const forme: Record<string, z.ZodTypeAny> = {};
  for (const question of questions) {
    const fermee = Object.hasOwn(CHOIX_FERMES_V2, question.id)
      ? CHOIX_FERMES_V2[question.id]
      : undefined;
    if (fermee) {
      forme[question.id] = texte(0, question.max)
        .refine((v) => choixValides(fermee, v), "Choix hors liste")
        .optional();
      continue;
    }
    forme[question.id] = question.obligatoire
      ? texte(question.min ?? 1, question.max)
      : texte(0, question.max).optional();
  }
  return z.object(forme).strict();
}

function schemaReponseV2Apporteur() {
  return z
    .object({
      commun: schemaCommunApporteurV2,
      categorie: schemaCategorie(QUESTIONS_APPORTEUR_V2),
      consentements: schemaConsentementsApporteurV2,
    })
    .strict();
}

/** Schéma complet d'une réponse, ou `null` si la catégorie ou la version est inconnue. */
function construireSchemaReponseV1(categorie: TeamCategory, version: string) {
  const questionnaire = getQuestionnaire(categorie, version);
  if (questionnaire === null) return null;
  return z
    .object({
      commun: schemaCommunV1,
      categorie: schemaCategorie(questionnaire.questions),
      consentements: schemaConsentementsV1,
    })
    .strict()
    .superRefine((v, ctx) => {
      if (v.commun.linkedin !== undefined && !v.consentements.linkedin) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["commun", "linkedin"],
          message: "Le lien LinkedIn n'est conservé qu'avec l'accord LinkedIn",
        });
      }
    });
}

type SchemaReponseV1 = NonNullable<ReturnType<typeof construireSchemaReponseV1>>;

/**
 * Schéma complet d'une réponse, ou `null` si la catégorie ou la version est inconnue.
 * `("apporteur", "v2")` rend le schéma v2. Pour toute autre valeur de `version` connue seulement à
 * l'exécution, le type reste celui de la v1 : les appelants actuels (v1 seulement) n'ont pas à
 * changer ; l'écran v2 (fiche suivante) appelle la forme littérale.
 */
export function schemaReponse(
  categorie: "apporteur",
  version: "v2",
): ReturnType<typeof schemaReponseV2Apporteur>;
export function schemaReponse(categorie: TeamCategory, version: string): SchemaReponseV1 | null;
export function schemaReponse(categorie: TeamCategory, version: string) {
  if (categorie === "apporteur" && version === "v2") return schemaReponseV2Apporteur();
  return construireSchemaReponseV1(categorie, version);
}
