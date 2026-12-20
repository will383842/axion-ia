/**
 * Catalogue d'exemples concrets (module PUR) : ce que l'IA change dans une TPE ou une PME, en bénéfices.
 * Chaque page de collaborateur en tire 4 à 6, de façon déterministe d'après son slug : le contenu varie
 * d'une page à l'autre (visibilité partout en France) et reste identique d'un rendu à l'autre.
 *
 * Voix : bénéfices d'abord, jamais de promesse chiffrée (« but visé » seulement), validation humaine
 * rappelée là où l'IA prépare un document.
 */

export interface ExempleConcret {
  id: string;
  /** Groupe thématique : le tirage pioche dans des thèmes distincts avant de se répéter. */
  theme: string;
  /** Groupe nominal, utilisable après « des solutions concrètes : ». */
  libelle: string;
  /** Une phrase de bénéfice pour la FAQ. */
  benefice: string;
  /** Mots-clés portés par l'exemple. */
  motsCles: ReadonlyArray<string>;
}

const e = (
  id: string,
  theme: string,
  libelle: string,
  benefice: string,
  ...motsCles: string[]
): ExempleConcret => ({ id, theme, libelle, benefice, motsCles });

export const EXEMPLES_CONCRETS: ReadonlyArray<ExempleConcret> = [
  // Relation client
  e(
    "chatbot-24h",
    "relation-client",
    "un service client disponible en continu par chatbot",
    "Vos clients obtiennent une réponse, avec un service disponible en continu, et votre équipe garde les cas qui demandent un humain.",
    "chatbot",
    "service client disponible en continu",
  ),
  e(
    "tri-emails",
    "relation-client",
    "le tri et la réponse aux e-mails",
    "Les e-mails sont classés et les réponses préparées, que vous relisez avant l'envoi.",
    "tri des e-mails",
    "réponse aux e-mails",
  ),
  e(
    "relances-clients",
    "relation-client",
    "des relances clients qui partent à temps",
    "Les impayés et les devis sans réponse sont relancés sans que personne n'ait à y penser.",
    "relances clients",
  ),
  e(
    "avis-clients",
    "relation-client",
    "l'analyse des avis clients",
    "Les avis sont résumés et les points qui reviennent ressortent, pour décider avec des faits.",
    "analyse d'avis clients",
  ),
  e(
    "faq-site",
    "relation-client",
    "une FAQ qui répond aux questions fréquentes de vos clients",
    "Les questions répétitives trouvent leur réponse sans mobiliser votre équipe.",
    "FAQ",
    "questions clients",
  ),
  e(
    "telephone-messages",
    "relation-client",
    "des demandes et rendez-vous traités hors horaires d'ouverture",
    "Les demandes reçues le soir ou le week-end sont prises en charge et vous les retrouvez classées au matin.",
    "prise de rendez-vous",
    "demandes clients",
  ),
  // Appels d'offres et veille
  e(
    "appels-offres",
    "appels-offres",
    "des dossiers d'appels d'offres préparés puis validés par un humain",
    "Le premier jet est prêt plus vite et c'est vous qui validez chaque réponse.",
    "appels d'offres",
    "dossiers de réponse",
  ),
  e(
    "veille-marches",
    "appels-offres",
    "une veille des marchés et appels d'offres qui vous concernent",
    "Vous voyez passer les opportunités utiles sans passer vos matinées sur les plateformes.",
    "veille",
    "marchés publics",
  ),
  e(
    "veille-concurrentielle",
    "appels-offres",
    "une veille concurrentielle régulière",
    "Les mouvements de vos concurrents sont résumés dans une note courte, à date fixe.",
    "veille concurrentielle",
  ),
  e(
    "veille-reglementaire",
    "appels-offres",
    "une veille réglementaire résumée en langage clair",
    "Les changements qui touchent votre métier sont repérés et expliqués simplement.",
    "veille réglementaire",
  ),
  e(
    "memoire-technique",
    "appels-offres",
    "des mémoires techniques réutilisés d'un dossier à l'autre",
    "Vos meilleures réponses servent de base aux suivantes, sans repartir d'une page blanche.",
    "mémoire technique",
  ),
  e(
    "fiches-reponses-types",
    "appels-offres",
    "une bibliothèque de réponses types prêtes à l'emploi",
    "Les réponses déjà validées se retrouvent en quelques secondes.",
    "réponses types",
  ),
  // Fin des tableaux Excel
  e(
    "fin-excel",
    "donnees",
    "la fin ou la simplification des tableaux Excel",
    "Moins de fichiers qui se copient, moins d'erreurs de saisie, moins de versions qui se contredisent.",
    "tableaux Excel",
    "simplification",
  ),
  e(
    "tableau-de-bord",
    "donnees",
    "un tableau de bord central pour piloter l'entreprise",
    "Les chiffres utiles sont au même endroit, à jour, sous les yeux du dirigeant.",
    "tableau de bord",
    "pilotage",
  ),
  e(
    "source-verite",
    "donnees",
    "une source de vérité unique pour vos données",
    "Tout le monde travaille sur la même information, plus de doute sur la bonne version.",
    "source de vérité unique",
    "données",
  ),
  e(
    "base-connaissances",
    "donnees",
    "des bases de connaissances interrogeables en langage courant",
    "Une procédure, une condition ou un historique se retrouve en une question, même quand la personne qui savait est absente.",
    "base de connaissances",
  ),
  e(
    "rapports-mensuels",
    "donnees",
    "des rapports mensuels produits automatiquement",
    "Le rapport du mois se prépare seul à partir de vos données, vous n'avez plus qu'à le lire.",
    "rapports mensuels automatiques",
    "reporting",
  ),
  e(
    "saisie-documents",
    "donnees",
    "la saisie automatique des informations de vos documents",
    "Les données des bons, factures et courriers entrent dans vos outils sans ressaisie.",
    "saisie automatique",
    "extraction de données",
  ),
  // Administratif et gestion
  e(
    "devis",
    "administratif",
    "des devis préparés en quelques minutes",
    "Le devis part le jour de la demande, avec vos conditions habituelles.",
    "devis",
  ),
  e(
    "factures",
    "administratif",
    "des factures préparées et contrôlées",
    "Les factures sont générées d'après vos données et les oublis se repèrent plus tôt.",
    "factures",
    "facturation",
  ),
  e(
    "comptes-rendus",
    "administratif",
    "des comptes rendus de réunions rédigés après chaque réunion",
    "Les décisions et les tâches de chacun sont notées sans que quelqu'un y passe sa soirée.",
    "comptes rendus de réunions",
  ),
  e(
    "conformite",
    "administratif",
    "la mise en ordre de la conformité et des documents internes",
    "Les procédures, chartes et registres sont rédigés et tenus à jour avec moins d'effort.",
    "conformité",
    "documents internes",
  ),
  e(
    "planification",
    "administratif",
    "une planification des équipes et des tournées plus simple",
    "Les plannings se construisent plus vite et se corrigent sans tout refaire à la main.",
    "planification",
    "plannings",
  ),
  e(
    "courriers-types",
    "administratif",
    "des courriers et contrats courants rédigés à partir de modèles",
    "Les documents de tous les jours sont prêts à relire, au bon format et au bon ton.",
    "courriers",
    "modèles de documents",
  ),
  // Vente et marketing
  e(
    "suivi-commercial",
    "commercial",
    "un suivi des prospects qui n'en oublie aucun",
    "Chaque contact est suivi, les prochaines actions sont rappelées, le pipeline reste lisible.",
    "suivi commercial",
    "prospects",
  ),
  e(
    "fiches-produits",
    "commercial",
    "des fiches produits rédigées et mises à jour plus vite",
    "Le catalogue se remplit et se corrige en lot, avec le ton de votre entreprise.",
    "fiches produits",
  ),
  e(
    "prospection-ciblee",
    "commercial",
    "des rendez-vous clients préparés avec des informations publiques",
    "Vous arrivez au rendez-vous en connaissant l'entreprise en face.",
    "préparation de rendez-vous",
    "prospection",
  ),
  e(
    "contenus-reseaux",
    "commercial",
    "des publications et des newsletters préparées pour vos réseaux",
    "Une présence régulière en ligne, sans y passer vos soirées.",
    "contenus",
    "newsletters",
    "réseaux sociaux",
  ),
  e(
    "traduction",
    "commercial",
    "la traduction de vos documents et de votre site",
    "Vos offres et vos documents se lisent dans la langue de vos clients et de vos fournisseurs.",
    "traduction",
  ),
  e(
    "propositions",
    "commercial",
    "des propositions personnalisées pour chaque client",
    "Chaque proposition reprend le contexte du client au lieu d'un modèle générique.",
    "propositions commerciales",
  ),
  // Ressources humaines
  e(
    "tri-candidatures",
    "rh",
    "le tri des candidatures pour le recrutement",
    "Les candidatures sont classées selon vos critères, la décision reste entre vos mains.",
    "recrutement",
    "tri de candidatures",
  ),
  e(
    "annonces",
    "rh",
    "des offres d'emploi rédigées et diffusées plus vite",
    "Une offre claire et attractive, prête à publier le jour même.",
    "offres d'emploi",
  ),
  e(
    "assistant-formation",
    "rh",
    "un assistant interne qui répond aux nouveaux arrivants",
    "Un nouveau comprend vos outils et vos méthodes en posant ses questions à un assistant, sans mobiliser un collègue.",
    "formation interne par assistant",
    "intégration",
  ),
  e(
    "integration",
    "rh",
    "un parcours d'intégration des nouveaux arrivants prêt à l'emploi",
    "Les premiers jours sont organisés, les documents sont remis et les points d'étape sont planifiés.",
    "intégration",
    "onboarding",
  ),
  e(
    "entretiens",
    "rh",
    "des entretiens annuels préparés avec leurs comptes rendus",
    "Les entretiens se préparent avec les faits de l'année, le compte rendu est prêt à relire.",
    "entretiens annuels",
  ),
  e(
    "questions-rh",
    "rh",
    "des réponses aux questions courantes des salariés",
    "Les questions qui reviennent trouvent leur réponse sans passer par le dirigeant.",
    "questions RH",
    "règles internes",
  ),
  // Production, terrain et métier
  e(
    "assistant-metier",
    "metier",
    "un assistant qui connaît vos produits et vos dossiers",
    "Les équipes de terrain retrouvent une information technique en quelques secondes.",
    "assistant métier",
    "terrain",
  ),
  e(
    "controle-qualite",
    "metier",
    "un contrôle qualité appuyé sur vos données",
    "Les écarts sont repérés plus tôt, avant qu'ils ne coûtent cher.",
    "qualité",
    "écarts",
  ),
  e(
    "stocks",
    "metier",
    "une aide à la gestion des stocks et des commandes fournisseurs",
    "Les ruptures et les surstocks se voient venir, les commandes se préparent plus vite.",
    "stocks",
    "commandes fournisseurs",
  ),
  e(
    "maintenance",
    "metier",
    "un suivi de la maintenance et des interventions",
    "Les interventions sont planifiées et tracées, les pannes répétées ressortent.",
    "maintenance",
    "interventions",
  ),
  e(
    "dossiers-clients",
    "metier",
    "des dossiers clients préparés avant chaque rendez-vous",
    "Chaque rendez-vous démarre avec l'historique sous les yeux.",
    "dossiers clients",
    "historique",
  ),
  e(
    "synthese-documents",
    "metier",
    "la synthèse de contrats, rapports et cahiers des charges",
    "Vous comprenez l'essentiel d'un document de cinquante pages en quelques minutes.",
    "synthèse de documents",
  ),
  // Pilotage et sécurité
  e(
    "bras-droit-ia",
    "pilotage",
    "un Bras droit IA qui prépare vos arbitrages au quotidien",
    "Le dirigeant gagne du temps sur la préparation et garde la décision.",
    "Bras droit IA",
    "assistant de direction",
  ),
  e(
    "automatisations",
    "pilotage",
    "des automatisations entre vos outils du quotidien",
    "Ce que votre équipe recopiait d'un outil à l'autre se transmet seul.",
    "automatisation",
    "outils",
  ),
  e(
    "regles-usage",
    "pilotage",
    "des règles d'usage de l'IA claires pour toute l'équipe",
    "Chacun sait ce qu'il peut confier à l'IA, et ce qui reste interne à l'entreprise.",
    "charte d'usage",
    "confidentialité",
  ),
  e(
    "priorites",
    "pilotage",
    "un repérage des tâches où l'IA fait gagner le plus de temps",
    "Vous commencez par ce qui rapporte, pas par ce qui est à la mode.",
    "priorisation",
    "gains de temps",
  ),
];

/** FNV-1a 32 bits : stable, sans dépendance. */
export function hacher(texte: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** PRNG déterministe (mulberry32) alimenté par le hash du slug. */
function generateur(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 4 à 6 exemples pour un slug : même slug, même tirage. Un exemple par thème d'abord (thèmes dans un
 * ordre dépendant du slug), jamais deux fois le même exemple.
 */
export function tirerExemples(slug: string): ExempleConcret[] {
  const h = hacher(slug.trim().toLowerCase());
  const alea = generateur(h);
  const nombre = 4 + (h % 3);
  const themes = [...new Set(EXEMPLES_CONCRETS.map((x) => x.theme))];
  for (let i = themes.length - 1; i > 0; i--) {
    const j = Math.floor(alea() * (i + 1));
    [themes[i], themes[j]] = [themes[j]!, themes[i]!];
  }
  const choisis: ExempleConcret[] = [];
  for (const theme of themes.slice(0, nombre)) {
    const groupe = EXEMPLES_CONCRETS.filter((x) => x.theme === theme);
    choisis.push(groupe[Math.floor(alea() * groupe.length)]!);
  }
  return choisis;
}

function liste(noms: ReadonlyArray<string>): string {
  if (noms.length <= 1) return noms.join("");
  return `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
}

/**
 * Les `max` premiers exemples COURTS du tirage du slug, pour la réponse courte (place comptée) :
 * les libellés de plus de 60 caractères passent après les autres.
 */
export function listeExemples(slug: string, max = 3): string {
  const tirage = tirerExemples(slug);
  const courts = tirage.filter((x) => x.libelle.length <= 60);
  const longs = tirage.filter((x) => x.libelle.length > 60);
  return liste([...courts, ...longs].slice(0, max).map((x) => x.libelle));
}

/** Les libellés du tirage du slug, dans l'ordre du tirage : un seul est cité dans la réponse courte. */
export function exemplesCandidats(slug: string): string[] {
  return tirerExemples(slug).map((x) => x.libelle);
}

/** Réponse de la FAQ commune « que peut apporter Axion-IA.com à mon entreprise ? » (4 à 6 exemples). */
export function reponseFaqExemples(slug: string): string {
  const ex = tirerExemples(slug);
  const lignes = ex.map(
    (x) => `${x.libelle.charAt(0).toLocaleUpperCase("fr")}${x.libelle.slice(1)} : ${x.benefice}`,
  );
  return `Le travail commence par une Journée IA : l'analyse de votre entreprise, d'où ressortent des solutions concrètes. Voici celles qui reviennent souvent. ${lignes.join(" ")} La Journée IA se prolonge par la formation de votre équipe.`;
}
