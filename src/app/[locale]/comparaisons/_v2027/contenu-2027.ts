/**
 * Textes v2027 des comparatifs (hub + trois fiches). Surcouche lue SEULEMENT par le nouveau corps (PC-D14) : l'ancienne
 * source `src/content/comparaisons.ts` n'est pas modifiée (ses montants non sourcés restent hors de cette version).
 * Règles : aucun prix ni délai chiffré (aucune source citée), points forts ET limites des deux options, notre intérêt
 * dit en tête, jamais de classement ni de note. Slugs, titres de métadonnées et descriptions : ceux de l'existant.
 */
import { COMPARISONS } from "@/content/comparaisons";

export const MAJ_COMPARATIFS_2027 = "2026-12-19";

/**
 * Date de consultation des sources (AAAA-MM-JJ). `null` tant qu'un humain n'a pas ouvert chaque lien : la mention
 * « consultée le … » n'est alors pas affichée (jamais de date inventée). À renseigner avant la bascule.
 */
export const DATE_CONSULTATION_SOURCES: string | null = null;

export const TITRE_HUB_2027 = "Comparatifs IA : que choisir ? · Axion-IA.com";
export const DESCRIPTION_HUB_2027 =
  "Trois comparatifs avec critères, limites, sources citées et notre intérêt déclaré.";

export const BREF_HUB_2027 =
  "Axion-IA.com compare les façons de mettre l’IA au travail : logiciel prêt à l’emploi, projet sur mesure, prestataire ou équipe interne. Chaque comparatif donne points forts, limites et sources de chaque option, et dit en tête que nous en sommes une.";

export const REGLES_2027: ReadonlyArray<{ titre: string; texte: string; pic: "t" | "j" | "e" }> = [
  { titre: "Critères publiés", texte: "Posés avant la conclusion.", pic: "t" },
  { titre: "Sources citées", texte: "Chaque source est nommée et liée.", pic: "j" },
  { titre: "Notre intérêt dit", texte: "Nous sommes une des options.", pic: "e" },
];

export const FAQ_HUB_2027: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "Ces comparatifs sont-ils neutres, alors qu’Axion-IA.com vend de l’IA\u00a0?",
    r: "Nous sommes l’une des options comparées, et nous le disons en tête de chaque fiche. Chaque comparatif nomme les points forts et les limites des deux options, les nôtres comprises. Les critères sont posés avant la conclusion, et les sources sont listées en bas de page.",
  },
  {
    q: "Comment choisir entre un logiciel IA, un prestataire et une équipe interne\u00a0?",
    r: "Commencez par la tâche à accomplir. Un besoin courant (préparer une réunion, traduire un document) se couvre souvent avec un logiciel prêt à l’emploi. Un besoin propre à votre métier peut justifier un projet sur mesure. Des projets réguliers et planifiés peuvent justifier une équipe interne. Les trois comparatifs détaillent chaque cas.",
  },
  {
    q: "Que contient un comparatif Axion-IA.com\u00a0?",
    r: "Chaque comparatif commence par une réponse en bref, puis donne les points forts et les limites de chaque option, un tableau de critères, les cas où choisir l’une ou l’autre, nos sources et notre intérêt déclaré. La date de dernière mise à jour est affichée en haut de la page.",
  },
  {
    q: "Les comparatifs donnent-ils des prix\u00a0?",
    r: "Nous publions un prix seulement s’il vient d’une source publique, citée à côté avec sa date. Les tarifs des logiciels changent souvent : consultez la grille de l’éditeur avant de décider. Pour un projet sur mesure, le prix se fixe sur devis écrit, après un échange.",
  },
  {
    q: "Comment signaler une erreur dans un comparatif\u00a0?",
    r: "Écrivez-nous depuis la page contact en indiquant le comparatif concerné et, si possible, la source qui le contredit. Nous vérifions, nous corrigeons, et la date de mise à jour affichée en haut de la page change seulement quand le contenu change.",
  },
];

export interface Option2027 {
  nom: string;
  exemple: string;
  pourQui: string;
  fort: string;
  limite: string;
}
export interface Fiche2027 {
  slug: string;
  /** Hub : étape de maturité (carte). */
  etape: string;
  /** Hub : les deux options côte à côte dans la carte. */
  versus: readonly [string, string];
  /** Hub : une phrase sous le titre de la carte. */
  resume: string;
  /** H1 : « Titre : que choisir ? » découpé pour l'accent. */
  titreAvant: string;
  /** Notre intérêt, dit en tête. */
  interet: string;
  /** « En bref » citable (40 mots au plus, nomme Axion-IA.com). */
  bref: string;
  optionA: Option2027;
  optionB: Option2027;
  criteres: ReadonlyArray<{ critere: string; a: string; b: string }>;
  verdicts: ReadonlyArray<{ si: string; alors: string }>;
  sources: ReadonlyArray<{ nom: string; url: string; note: string }>;
  limites: ReadonlyArray<string>;
  faq: ReadonlyArray<{ q: string; r: string }>;
}

const CNIL = {
  nom: "CNIL : intelligence artificielle",
  url: "https://www.cnil.fr/fr/intelligence-artificielle",
  note: "Données personnelles et IA : points d’attention, quel que soit le choix.",
};

export const FICHES_2027: Readonly<Record<string, Fiche2027>> = {
  "cabinet-ia-vs-saas-generique": {
    slug: "cabinet-ia-vs-saas-generique",
    etape: "Vous démarrez",
    versus: ["Outil prêt à l’emploi", "IA sur mesure"],
    resume:
      "Commencez par l’outil prêt à l’emploi. Le sur-mesure se justifie quand le besoin est propre à votre métier.",
    titreAvant: "IA toute prête ou IA sur mesure\u00a0: ",
    interet:
      "Notre intérêt : Axion-IA.com réalise des projets sur mesure. Lisez avec cette réserve.",
    bref: "Axion-IA.com conseille de commencer par un outil d’IA prêt à l’emploi (ChatGPT, Copilot, Gemini) pour les besoins courants : rédiger, résumer, traduire. Un projet sur mesure se justifie quand un besoin propre à votre métier revient : vos documents, vos outils.",
    optionA: {
      nom: "Outil prêt à l’emploi",
      exemple: "ChatGPT, Microsoft Copilot, Gemini…",
      pourQui: "Besoins courants : rédiger, résumer, traduire.",
      fort: "Disponible tout de suite, sans projet.",
      limite: "Demande un réglage pour connaître vos documents et vos outils.",
    },
    optionB: {
      nom: "IA sur mesure",
      exemple: "Un projet réalisé par un prestataire, dont Axion-IA.com",
      pourQui: "Besoins propres à votre métier.",
      fort: "Branchée sur votre organisation dès la conception.",
      limite: "Demande un projet et un devis ; inutile pour un besoin courant.",
    },
    criteres: [
      {
        critere: "Besoins couverts",
        a: "Les besoins courants, communs à beaucoup d’entreprises",
        b: "Les besoins propres à votre métier",
      },
      {
        critere: "Mise en route",
        a: "Un compte et une prise en main, sans projet",
        b: "Un projet cadré, chiffré sur devis",
      },
      {
        critere: "Facturation",
        a: "Abonnement, en général par utilisateur (grille de l’éditeur)",
        b: "Devis écrit, selon le projet",
      },
      {
        critere: "Vos documents et outils",
        a: "À connecter ou à fournir, selon l’offre choisie",
        b: "Pris en compte dès la conception",
      },
      {
        critere: "Évolution",
        a: "L’éditeur fait évoluer l’outil, vous suivez",
        b: "Elle évolue selon ce que vous décidez avec le prestataire",
      },
      {
        critere: "Dépendance",
        a: "À un éditeur et à ses conditions",
        b: "À un prestataire : prévoir la reprise et la documentation",
      },
    ],
    verdicts: [
      {
        si: "Vos besoins sont courants : rédiger, résumer, traduire.",
        alors: "L’outil prêt à l’emploi.",
      },
      {
        si: "Un besoin propre à votre métier revient souvent.",
        alors: "Un projet sur mesure, à chiffrer.",
      },
      {
        si: "Vous démarrez et ne savez pas encore.",
        alors: "L’outil prêt à l’emploi, puis voir où il bute.",
      },
    ],
    sources: [
      {
        nom: "Grille tarifaire publique de l’éditeur de ChatGPT",
        url: "https://openai.com/chatgpt/pricing/",
        note: "Prix d’abonnement : à lire chez l’éditeur, jamais recopié ici.",
      },
      {
        nom: "Présentation officielle de Microsoft 365 Copilot",
        url: "https://www.microsoft.com/fr-fr/microsoft-365/copilot",
        note: "Ce que l’outil couvre, selon son éditeur.",
      },
      {
        nom: "Présentation officielle de Gemini pour Google Workspace",
        url: "https://workspace.google.com/solutions/ai/",
        note: "Ce que l’outil couvre, selon son éditeur.",
      },
      CNIL,
    ],
    limites: [
      "Aucun prix d’abonnement : ils changent, lisez la grille de l’éditeur.",
      "Aucun classement ni note : le bon choix dépend de vos tâches.",
      "Il ne couvre pas tous les outils du marché.",
    ],
    faq: [
      {
        q: "Un outil IA prêt à l’emploi suffit-il pour mon entreprise\u00a0?",
        r: "Oui, pour les besoins courants : rédiger, résumer, traduire, analyser un document. Il ne couvre pas, sans réglage, ce qui est propre à votre métier : vos façons de faire internes, vos documents ou vos outils. Si ces besoins reviennent souvent, une IA sur mesure peut valoir d’être chiffrée.",
      },
      {
        q: "Quand passer d’un outil prêt à l’emploi à une IA sur mesure\u00a0?",
        r: "Passez au sur-mesure quand un besoin propre à votre métier revient souvent et que l’outil prêt à l’emploi bute dessus : documents internes, outils à relier, façon de faire particulière. Tant que vos besoins restent courants, commencer par l’outil prêt à l’emploi est le choix le plus simple.",
      },
      {
        q: "Combien coûte une IA sur mesure, comparée à un abonnement\u00a0?",
        r: "Un outil prêt à l’emploi se facture en général par abonnement et par utilisateur, selon la grille publique de l’éditeur. Un projet sur mesure se chiffre sur devis écrit, après un échange, car son prix dépend du besoin. Nous ne publions pas de prix qui ne vienne pas d’une source datée.",
      },
      {
        q: "L’outil prêt à l’emploi et l’IA sur mesure sont-ils complémentaires\u00a0?",
        r: "Oui. L’outil prêt à l’emploi couvre les besoins courants de vos équipes, tandis que l’IA sur mesure répond aux besoins propres à votre métier. Beaucoup d’entreprises commencent par le premier, repèrent là où il bute, puis décident si un projet sur mesure se justifie.",
      },
    ],
  },
  "fine-tuning-vs-rag": {
    slug: "fine-tuning-vs-rag",
    etape: "Vous déployez",
    versus: ["IA qui lit vos documents", "IA réentraînée"],
    resume:
      "Faire lire vos documents à l’IA suffit dans la plupart des cas. Réentraîner se justifie dans des cas précis.",
    titreAvant: "IA qui lit vos documents ou IA réentraînée\u00a0: ",
    interet:
      "Notre intérêt : Axion-IA.com met en place des assistants qui lisent vos documents. Lisez avec cette réserve.",
    bref: "Axion-IA.com conseille de commencer par une IA qui lit vos documents au moment de répondre : elle se met à jour dès que vos documents changent. Réentraîner un modèle se justifie dans des cas précis, détaillés plus bas.",
    optionA: {
      nom: "IA qui lit vos documents",
      exemple: "Un assistant qui répond à partir de vos documents",
      pourQui: "Répondre avec vos documents, qui changent souvent.",
      fort: "Se met à jour dès que vos documents changent.",
      limite: "Dépend de la qualité et du classement de vos documents.",
    },
    optionB: {
      nom: "IA réentraînée",
      exemple: "Un modèle réentraîné sur vos données",
      pourQui: "Un style ou un comportement très particulier, stable dans le temps.",
      fort: "Peut adopter un style propre ; il peut aussi tourner chez vous, si vous l’hébergez.",
      limite: "Plus long à préparer ; chaque évolution demande un nouvel entraînement.",
    },
    criteres: [
      {
        critere: "Besoin couvert",
        a: "Répondre à partir de vos documents et de leurs mises à jour",
        b: "Faire adopter au modèle un style ou un comportement précis",
      },
      {
        critere: "Mise en route",
        a: "Préparer et classer vos documents, puis les relier à l’IA",
        b: "Constituer un jeu d’exemples de qualité, puis entraîner et tester",
      },
      {
        critere: "Mises à jour",
        a: "Vos documents changent, les réponses suivent",
        b: "Un nouvel entraînement à chaque évolution importante",
      },
      {
        critere: "Source des réponses",
        a: "Les documents consultés peuvent être cités",
        b: "La réponse vient du modèle, plus difficile à vérifier",
      },
      {
        critere: "Données sensibles",
        a: "Les extraits utiles sont envoyés à l’outil d’IA (hébergé chez vous seulement si vous le choisissez) : accès à encadrer",
        b: "Les données servent à l’entraînement : à encadrer dès le départ",
      },
      {
        critere: "Dépendance",
        a: "À la qualité de vos documents",
        b: "Au modèle de départ, qui évolue de son côté",
      },
    ],
    verdicts: [
      {
        si: "Vous voulez des réponses fondées sur vos documents, qui évoluent.",
        alors: "L’IA qui lit vos documents.",
      },
      {
        si: "Vous avez beaucoup d’exemples métier et un style très particulier à obtenir.",
        alors: "Une IA réentraînée, à chiffrer.",
      },
      {
        si: "Vous ne savez pas encore lequel convient.",
        alors: "L’IA qui lit vos documents : plus simple à essayer et à corriger.",
      },
    ],
    sources: [CNIL],
    limites: [
      "Aucun prix ni délai : ils dépendent du projet et se fixent sur devis.",
      "Aucun classement ni note : le bon choix dépend de vos documents et de vos besoins.",
      "Il simplifie : les deux approches peuvent aussi se combiner.",
    ],
    faq: [
      {
        q: "Faut-il réentraîner une IA pour qu’elle connaisse mes documents\u00a0?",
        r: "Dans la plupart des cas, non. Il est plus courant de lui faire lire vos documents au moment de répondre : elle s’appuie sur vos fichiers sans être réentraînée. Le réentraînement se justifie pour un style ou un comportement précis, pas pour retrouver une information.",
      },
      {
        q: "Que se passe-t-il quand mes documents changent\u00a0?",
        r: "Avec une IA qui lit vos documents, les réponses suivent dès que les documents sont à jour. Avec une IA réentraînée, il faut en général relancer un entraînement pour intégrer une évolution importante, ce qui demande du temps et un nouveau contrôle.",
      },
      {
        q: "Mes données restent-elles confidentielles\u00a0?",
        r: "Cela dépend de l’outil choisi et de son contrat. Dans les deux cas, vérifiez où sont traitées les données et qui y accède. La CNIL publie des points d’attention sur l’IA et les données personnelles ; nous les citons en source.",
      },
      {
        q: "Peut-on combiner les deux approches\u00a0?",
        r: "Oui. Une IA peut être réentraînée pour adopter un style, puis lire vos documents pour répondre avec des informations à jour. Pour la plupart des besoins, commencer par la lecture de documents suffit, puis décider si un réentraînement apporte quelque chose.",
      },
    ],
  },
  "internalisation-vs-externalisation": {
    slug: "internalisation-vs-externalisation",
    etape: "Vous passez à l’échelle",
    versus: ["Prestataire", "Équipe interne"],
    resume:
      "Un prestataire tant que vos projets sont occasionnels. Une équipe interne quand ils sont réguliers et planifiés.",
    titreAvant: "Internaliser ou externaliser l’IA\u00a0: ",
    interet: "Notre intérêt : Axion-IA.com est un prestataire. Lisez avec cette réserve.",
    bref: "Axion-IA.com conseille de faire appel à un prestataire tant que vos projets d’IA sont occasionnels. Une équipe interne se justifie quand vos besoins sont réguliers et planifiés sur la durée. Sans plan clair, la souplesse d’un prestataire l’emporte.",
    optionA: {
      nom: "Prestataire",
      exemple: "Un cabinet ou une agence, dont Axion-IA.com",
      pourQui: "Des projets occasionnels ou un premier projet.",
      fort: "Démarrage rapide et plusieurs spécialités à la demande.",
      limite: "Le savoir-faire reste chez le prestataire : prévoir la reprise.",
    },
    optionB: {
      nom: "Équipe interne",
      exemple: "Une ou plusieurs personnes dédiées à l’IA dans votre entreprise",
      pourQui: "Des besoins réguliers, planifiés sur la durée.",
      fort: "Connaît votre entreprise et capitalise sur chaque projet.",
      limite: "Demande de recruter, de former et de lui donner du travail suivi.",
    },
    criteres: [
      {
        critere: "Régularité des projets",
        a: "Adapté aux projets occasionnels",
        b: "Adaptée à un flux régulier et planifié",
      },
      {
        critere: "Démarrage",
        a: "Rapide : l’équipe existe déjà",
        b: "Plus long : recruter ou former",
      },
      {
        critere: "Compétences",
        a: "Plusieurs spécialités, mobilisées au besoin",
        b: "Celles des personnes recrutées ou formées",
      },
      {
        critere: "Coût",
        a: "Variable, par projet, sur devis écrit",
        b: "Fixe : salaires et formation, quel que soit le volume",
      },
      {
        critere: "Connaissance de votre entreprise",
        a: "À transmettre à chaque projet",
        b: "Acquise et conservée dans l’équipe",
      },
      {
        critere: "Dépendance",
        a: "À un prestataire : prévoir la reprise et la documentation",
        b: "Aux personnes en poste : prévoir les départs",
      },
    ],
    verdicts: [
      {
        si: "Vos projets d’IA sont occasionnels ou vous démarrez.",
        alors: "Un prestataire.",
      },
      {
        si: "Vos besoins sont réguliers et planifiés sur la durée.",
        alors: "Une équipe interne.",
      },
      {
        si: "Vous avez un plan clair sur une partie seulement.",
        alors: "Une personne référente en interne, appuyée par un prestataire.",
      },
    ],
    sources: [
      {
        nom: "Règlement européen sur l’IA (AI Act), texte officiel",
        url: "https://eur-lex.europa.eu/eli/reg/2024/1689/oj",
        note: "Le texte de référence sur l’IA en Europe : il s’applique quel que soit le choix.",
      },
    ],
    limites: [
      "Aucun prix ni seuil de rentabilité : ils dépendent de votre situation.",
      "Aucun classement ni note : le bon choix dépend de la régularité de vos projets.",
      "Il ne remplace pas une étude de vos besoins.",
    ],
    faq: [
      {
        q: "Quand faut-il recruter une équipe IA plutôt que faire appel à un prestataire\u00a0?",
        r: "Quand vos besoins sont réguliers et planifiés sur la durée : une équipe interne connaît votre entreprise et capitalise sur chaque projet. Tant que vos projets sont occasionnels ou mal définis, la souplesse d’un prestataire est le choix le plus simple.",
      },
      {
        q: "Peut-on combiner un prestataire et une personne en interne\u00a0?",
        r: "Oui, c’est une voie courante. Une personne référente en interne fixe les priorités et fait le lien avec les équipes, et un prestataire apporte les compétences au cas par cas. Vous gardez la connaissance de votre entreprise sans recruter toute une équipe.",
      },
      {
        q: "Que prévoir pour ne pas dépendre d’un prestataire\u00a0?",
        r: "Demandez la documentation et la reprise des accès dès le devis, et faites valider que vos équipes savent utiliser et faire évoluer ce qui est livré. La dépendance se prépare avant le projet, pas à sa fin.",
      },
      {
        q: "Donnez-vous un seuil de budget pour choisir\u00a0?",
        r: "La bonne réponse dépend surtout de la régularité de vos projets : nous ne publions donc aucun seuil qui ne vienne pas d’une source datée. Un échange permet de situer votre cas.",
      },
    ],
  },
};

export const SLUGS_2027: ReadonlyArray<string> = COMPARISONS.map((c) => c.slug);

/** Le texte du H1 de la fiche vient de l'existant (`fr.title`) : « …que choisir ? ». */
export function titreFiche(slug: string): string {
  return COMPARISONS.find((c) => c.slug === slug)?.fr.title ?? "";
}

/** Insécable avant « : », « ? » et « ! » : jamais de ponctuation seule en début de ligne dans une carte. */
export function insecable(texte: string): string {
  return texte.replace(/ ([:?!])/g, "\u00a0$1");
}
