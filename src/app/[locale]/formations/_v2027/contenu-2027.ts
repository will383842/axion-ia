/**
 * Textes éditoriaux de la famille « Formations IA » v2027 (hub + gabarit de fiche).
 * Source : maquettes `20-formations/` du dépôt des plans (corrigées le 16/12/2026).
 * Surcouche PC-D14 : ces textes ne sont lus QUE par le nouveau corps ; le catalogue partagé (`catalog-v2.ts`)
 * n'est pas modifié, l'ancienne page reste identique.
 *
 * Aucun prix en dur : le seul prix public (la Journée IA) vient de `pricing.ts`, l'effectif de `effectif.ts`.
 * Aucune durée de formation, aucun délai chiffré (décision du 16/12).
 */
import { EFFECTIF_MAX, EFFECTIF_MIN, EFFECTIF_SEMINAIRE_MAX } from "@/content/formations/effectif";
import { PREMIER_CONTACT } from "@/content/offre";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import { getFormationsV2ByCategorie } from "@/content/formations/catalog-v2";

/** « Parlons-en. » + la phrase officielle du premier contact (`offre.ts`), jamais retapée. */
export const APPUI_FIN = `Parlons-en. ${PREMIER_CONTACT.charAt(0).toUpperCase()}${PREMIER_CONTACT.slice(1)}.`;

export const DATE_MAJ_2027 = "2026-12-25";
export const DATE_MAJ_2027_LISIBLE = "25 décembre 2026";

export const NB_GENERALES = getFormationsV2ByCategorie("generale").length;
export const NB_METIERS = getFormationsV2ByCategorie("metier").length;
export const NB_SECTEURS = getFormationsV2ByCategorie("secteur").length;
export const NB_FORMATIONS = NB_GENERALES + NB_METIERS + NB_SECTEURS;

const PRIX_JOURNEE = formatTierPrice(JOURNEE_IA_TIER, "fr");

export const HUB = {
  /** H1 de la maquette (19/12) : « des équipes plus productives » ; la balise <title> garde « sur vos dossiers » (FICHE-SEO). */
  titre: {
    avant: "Formation IA en entreprise : des équipes plus ",
    accent: "productives",
    apres: ".",
  },
  h1Texte: "Formation IA en entreprise : des équipes plus productives.",
  appui: "Sur leurs propres dossiers, par métier ou par secteur.",
  titreMeta: "Formation IA en entreprise, sur vos dossiers · Axion-IA.com",
  description: `Formation IA en entreprise : ${NB_GENERALES} formations générales, ${NB_METIERS} par métier, ${NB_SECTEURS} par secteur, sur vos dossiers. Sur site ou à distance, par groupe, sur devis.`,
  enBref: `Axion-IA.com forme vos équipes à l’IA sur leurs propres dossiers : ${NB_FORMATIONS} formations, générales, par métier ou par secteur. Par groupe de ${EFFECTIF_MIN} à ${EFFECTIF_MAX} personnes, sur site partout en France ou à distance, sur devis.`,
  nom: "Formations IA",
  /** Texte de remplacement du dessin du héros : ce qu'il montre, avec le sujet de la page. */
  altVisuel:
    "Dessin d’une formation IA en entreprise : au tableau, une formatrice montre trois tâches enchaînées à une équipe vue de dos.",
} as const;

/** Cartes des formations générales : libellé de pastille et phrase d'appui (une ligne, sans durée). */
export const GENERALES: Readonly<
  Record<string, { pastille: string; appui: string; titre?: string; icone: string }>
> = {
  "ia-pour-bien-commencer": {
    pastille: "Pour débuter",
    appui: "Comprendre, puis utiliser.",
    icone: "etincelle",
  },
  "ia-pour-bien-commencer-journee": {
    pastille: "En pratique",
    appui: "Pratiquer sur ses tâches.",
    titre: "IA pour bien commencer, en pratique",
    icone: "crayon",
  },
  "ia-pour-les-equipes": {
    pastille: "En équipe",
    appui: "Une pratique commune.",
    icone: "equipe",
  },
  "ia-pour-l-automatisation": {
    pastille: "Automatisation",
    appui: "Premières automatisations.",
    icone: "eclair",
  },
};

/** Étiquette courte et pictogramme des formations par métier (clé = slug). */
export const METIERS: Readonly<Record<string, { nom: string; icone: string }>> = {
  "ia-pour-les-rh": { nom: "RH", icone: "equipe" },
  "ia-pour-le-marketing": { nom: "Marketing", icone: "megaphone" },
  "ia-pour-les-commerciaux": { nom: "Commercial", icone: "poignee" },
  "ia-pour-la-finance": { nom: "Finance", icone: "calcul" },
  "ia-pour-le-juridique": { nom: "Juridique", icone: "contrat" },
  "ia-pour-la-production": { nom: "Production", icone: "casque" },
  "ia-pour-les-achats": { nom: "Achats", icone: "panier" },
  "ia-pour-la-relation-client": { nom: "Relation client", icone: "casque-audio" },
  "ia-pour-l-it": { nom: "IT", icone: "ecran" },
};

export const SECTEURS: Readonly<Record<string, { nom: string; icone: string }>> = {
  "ia-pour-la-sante": { nom: "Santé", icone: "bouclier" },
  "ia-pour-le-btp": { nom: "BTP", icone: "casque" },
  "ia-pour-l-immobilier": { nom: "Immobilier", icone: "batiment" },
  "ia-pour-le-commerce": { nom: "Commerce", icone: "panier" },
  "ia-pour-l-hotellerie-restauration": { nom: "Hôtellerie, restauration", icone: "cloche" },
  "ia-pour-l-industrie": { nom: "Industrie", icone: "eclair" },
  "ia-pour-le-transport-logistique": { nom: "Transport, logistique", icone: "camion" },
  "ia-pour-la-banque-assurance": { nom: "Banque, assurance", icone: "euro" },
};

export const SEMINAIRE_SLUG = "seminaire-ia-toute-l-entreprise-1j";

export const HUB_SECTIONS = {
  commencer: { avant: "Formation IA : par où ", accent: "commencer", apres: " ?" },
  generales: { avant: "Quatre formations IA pour ", accent: "toute l’équipe" },
  metiers: { avant: "Une formation IA par ", accent: "métier" },
  secteurs: { avant: "Une formation IA par ", accent: "secteur" },
  regulier: { avant: "Séminaire IA et rendez-vous ", accent: "réguliers" },
  faq: { avant: "Vos questions sur la ", accent: "formation IA", apres: " en entreprise" },
  fin: { avant: "Des équipes plus ", accent: "productives", apres: " ?" },
} as const;

export const SEMINAIRE_APPUI = "Toute l’entreprise réunie, en présentiel. Sur devis.";
export const REGULIER_APPUI =
  "Un rendez-vous à rythme régulier, choisi avec vous, pour garder le cap. Sur devis.";
export const SEMINAIRE_GRAND = `${EFFECTIF_SEMINAIRE_MAX}`;

export const FAQ_HUB: ReadonlyArray<{ q: string; r: string }> = [
  {
    q: "Combien coûte une formation IA pour une entreprise ?",
    r: `Une formation IA est facturée sur devis écrit, hors taxes, par groupe de ${EFFECTIF_MIN} à ${EFFECTIF_MAX} stagiaires, jamais par personne. Le prix dépend de la formation, de son contenu et du format, sur site ou à distance. Le seul prix affiché par Axion-IA.com est celui de la Journée IA : ${PRIX_JOURNEE}.`,
  },
  {
    q: "Combien de personnes peuvent suivre une session ?",
    r: `De ${EFFECTIF_MIN} à ${EFFECTIF_MAX} stagiaires par session, au même prix : le tarif est par groupe, jamais par personne. Pour réunir toute l’entreprise en même temps, jusqu’à ${EFFECTIF_SEMINAIRE_MAX} personnes, le séminaire IA prend le relais : en présentiel, sur devis, avec une organisation en tables de 6 à 8 personnes.`,
  },
  {
    q: "Quelle formation IA choisir ?",
    r: "Pour débuter, « IA pour bien commencer » (version courte ou version approfondie) est le point d’entrée. Ensuite, « IA pour les équipes » installe une pratique commune, « IA pour l’automatisation » vos premières automatisations, et les formations par métier ou par secteur travaillent vos dossiers. Un doute ? Un échange, en visio ou par téléphone, gratuit et sans engagement, aide à choisir.",
  },
  {
    q: "Quels outils d’IA utilise-t-on en formation ?",
    r: "Trois assistants courants en entreprise : ChatGPT, Claude et Gemini. Vous apprenez à choisir le bon outil selon la tâche et à écrire des consignes réutilisables. Chacun travaille sur ses propres dossiers, avec des comptes préparés en amont avec vous si besoin.",
  },
  {
    q: "Une formation longue peut-elle être étalée ?",
    r: "Oui. Les formations les plus complètes (automatisation, production, IT, industrie) peuvent se répartir en plusieurs sessions, espacées selon votre rythme. Cela laisse le temps de pratiquer entre deux sessions, puis de revenir avec des questions concrètes.",
  },
  {
    q: "En quoi est-ce différent d’un organisme de formation classique ?",
    r: "Une formation Axion-IA.com se fait sur les dossiers de vos équipes, pas sur un cours théorique : la méthode AXION est démontrée en direct, puis chacun l’applique à ses propres tâches. Vos collaborateurs repartent avec des usages à installer dès la fin de la formation, pas avec un cours à relire.",
  },
  {
    q: "Où ont lieu les formations ?",
    r: "Sur votre site, partout en France, ou à distance. La Journée IA, qui réunit un audit le matin et une formation l’après-midi, se tient toujours dans vos locaux, avec vos équipes et vos outils habituels. Le premier échange, gratuit et sans engagement, se fait en visio ou par téléphone.",
  },
];

/** Fiche : titres de section et libellés fixes. */
export const FICHE = {
  pastilles: (effectif: string) => ["Sur site ou à distance", effectif, "Sur devis"] as const,
  avantApres: { avant: "Avant", apres: "Après" },
  renvoi: {
    titre: { avant: "Pas encore ", accent: "commencé", apres: " ?" },
    cle: "Le bon point de départ",
    carte: "La Journée IA",
    appui: "Audit le matin, formation l’après-midi.",
  },
  programmeTitre: { avant: "Quatre ", accent: "modules", apres: ", du cadre à la pratique" },
  barre: "Où passe le temps : la plus grande part est consacrée à l’atelier de pratique.",
  prixTexte: "Sur devis écrit, hors taxes, par groupe, jamais par personne.",
  accessibilite:
    "Formation accessible aux personnes en situation de handicap : le référent handicap d’Axion-IA.com étudie avec vous toute demande d’adaptation.",
  finAppui: APPUI_FIN,
  fin: { liens: "Pour aller plus loin" },
} as const;

/**
 * « En bref » de chaque fiche (audit GEO et SEO du 25/12/2026) : ce que l'équipe apprend à faire, tiré des situations
 * visibles de SA fiche. Le format et le prix (`EN_BREF_FORMAT`) sont ajoutés à la suite par `preparerFiche`.
 * Les fiches « RH » et « séminaire » gardent leur texte propre (`SURCOUCHE_FICHES`).
 */
export const EN_BREF_FICHES: Readonly<Record<string, string>> = {
  "ia-pour-bien-commencer":
    "Axion-IA.com fait faire à vos équipes leurs premiers pas avec l’IA : choisir le bon outil et l’utiliser sur une tâche réelle de leur quotidien, comme un e-mail à écrire ou un document à résumer.",
  "ia-pour-bien-commencer-journee":
    "Après la Journée IA, Axion-IA.com fait pratiquer davantage vos équipes sur leurs propres tâches, en atelier guidé : synthèse d’un rapport, e-mail délicat, note technique à rendre lisible.",
  "ia-pour-les-equipes":
    "Axion-IA.com transforme des usages dispersés de l’IA en une pratique commune à l’équipe : des demandes partagées que chacun peut rejouer, des documents produits en série et contrôlés par échantillon.",
  "ia-pour-l-automatisation":
    "Axion-IA.com apprend à vos équipes à repérer les tâches répétitives et à bâtir une première automatisation sur un cas réel, avec un point de relecture humaine.",
  "ia-pour-le-marketing":
    "Axion-IA.com forme vos équipes marketing à l’IA : écrire dans le ton de l’entreprise, décliner une idée en plusieurs formats, tenir un calendrier éditorial, analyser les campagnes.",
  "ia-pour-les-commerciaux":
    "Axion-IA.com forme vos commerciaux à l’IA : préparer un rendez-vous, rédiger une proposition, trier un portefeuille et relancer les prospects.",
  "ia-pour-la-finance":
    "Axion-IA.com forme vos équipes finance à l’IA : tirer l’essentiel d’un rapport, obtenir et tester une formule de tableur, rédiger le commentaire du reporting.",
  "ia-pour-le-juridique":
    "Axion-IA.com forme vos équipes juridiques à l’IA : repérer les clauses à risque d’un contrat, comparer un accord de confidentialité à ce que vous acceptez d’ordinaire, préparer un courrier type.",
  "ia-pour-la-production":
    "Axion-IA.com forme vos équipes de production à l’IA : passage de consigne de fin de poste, mode opératoire, causerie sécurité, commentaire du mois.",
  "ia-pour-les-achats":
    "Axion-IA.com forme vos équipes achats à l’IA : aligner des offres ligne à ligne, structurer une consultation, suivre une commande en retard, préparer une renégociation.",
  "ia-pour-la-relation-client":
    "Axion-IA.com forme votre relation client à l’IA : neutraliser une demande avant de la confier à un outil, répondre à une réclamation, reprendre un long dossier, tenir des réponses types homogènes.",
  "ia-pour-l-it":
    "Axion-IA.com forme vos équipes IT à l’IA : générer des tests, passer un changement en revue, écrire une procédure d’astreinte, transformer un besoin flou en spécification.",
  "ia-pour-la-sante":
    "Axion-IA.com forme vos équipes de santé à l’IA sur leurs écrits : un courrier produit à partir d’un cas rendu non identifiant, un protocole interrogé avec renvoi à la page, une trame de projet personnalisé.",
  "ia-pour-le-btp":
    "Axion-IA.com forme vos équipes du BTP à l’IA : dicter un compte rendu de chantier, interroger un CCTP, dégrossir la trame d’un mémoire technique, préparer une causerie sécurité.",
  "ia-pour-l-immobilier":
    "Axion-IA.com forme vos équipes immobilières à l’IA : rédiger une annonce à partir des pièces du dossier, la décliner sur plusieurs supports, répondre aux prospects, mettre au propre des notes d’assemblée générale.",
  "ia-pour-le-commerce":
    "Axion-IA.com forme vos équipes du commerce à l’IA : produire des fiches produits en série, en barrer ce qui n’est pas prouvé, répondre à un avis client, analyser les ventes.",
  "ia-pour-l-hotellerie-restauration":
    "Axion-IA.com forme vos équipes d’hôtel et de restaurant à l’IA : répondre à un avis négatif, préparer les messages de réservation, décrire et traduire la carte, avec les mentions réglementées recopiées depuis la fiche technique.",
  "ia-pour-l-industrie":
    "Axion-IA.com forme vos équipes de l’industrie à l’IA : rédiger une fiche de non-conformité, répondre à un questionnaire client avec les preuves, préparer une revue d’écart, clarifier un mode opératoire.",
  "ia-pour-le-transport-logistique":
    "Axion-IA.com forme vos équipes de transport et de logistique à l’IA : dicter une consigne de livraison, écrire un courrier de réserve, préparer une demande d’affrètement et une synthèse d’exploitation.",
  "ia-pour-la-banque-assurance":
    "Axion-IA.com forme vos équipes de banque et d’assurance à l’IA : rédiger un courrier motivé, tenir des réponses types homogènes, trier les pièces d’un dossier. La décision reste la vôtre.",
};
export const EN_BREF_FORMAT = `Par groupe de ${EFFECTIF_MIN} à ${EFFECTIF_MAX} personnes, sur site partout en France ou à distance. Sur devis.`;

/**
 * Surcouche de la fiche exemple (maquette `ia-pour-les-rh`). Les autres fiches lisent le catalogue, nettoyé de toute durée.
 */
export const SURCOUCHE_FICHES: Readonly<
  Record<
    string,
    {
      enBref?: string;
      appui?: string;
      icones?: ReadonlyArray<string>;
      /** Situations et modules écrits dans la maquette de la fiche exemple (sinon : lus dans le catalogue). */
      situations?: ReadonlyArray<{ titre: string; detail: string }>;
      modules?: ReadonlyArray<string>;
      titreModules?: { avant: string; accent: string; apres?: string };
      metaTitre?: string;
      faq?: ReadonlyArray<{ q: string; r: string }>;
      pastilles?: readonly [string, string, string];
      format?: string;
      metaDescription?: string;
      avant?: string;
      apres?: string;
      titreAccent?: string;
      /** H1 court de la fiche (≤ 45 caractères) quand celui du catalogue, écrit pour `<title>`, est trop long. */
      h1Court?: string;
      titreSituations?: { avant: string; accent: string };
      titreAvantApres?: { avant: string; accent: string };
      titreFaq?: { avant: string; accent: string };
      titreFin?: { avant: string; accent: string; apres?: string };
    }
  >
> = {
  // « Une journée » dans un titre est une durée implicite (jury registre 16/12) : titre et description réécrits ici.
  "ia-pour-bien-commencer": {
    h1Court: "Formation IA pour bien commencer",
    titreAccent: "bien commencer",
  },
  "ia-pour-les-equipes": {
    h1Court: "Formation IA pour les équipes : gagner du temps",
    titreAccent: "gagner du temps",
    metaTitre: "Formation IA des équipes : gagner du temps · Axion-IA.com",
  },
  "ia-pour-bien-commencer-journee": {
    h1Court: "IA pour bien commencer : pratiquer davantage",
    titreAccent: "pratiquer davantage",
    metaTitre: "Formation IA en pratique, après la Journée IA · Axion-IA.com",
    metaDescription:
      "Formation IA pour pratiquer davantage sur ses propres tâches, après la Journée IA, en atelier guidé. Sur site ou à distance, par groupe, sur devis.",
  },
  [SEMINAIRE_SLUG]: {
    h1Court: "Séminaire IA : fédérer toutes vos équipes",
    titreAccent: "toutes vos équipes",
    enBref: `Axion-IA.com réunit toute l’entreprise en présentiel, jusqu’à ${EFFECTIF_SEMINAIRE_MAX} personnes : cadrer les usages et partager la méthode AXION. Sur devis.`,
    pastilles: ["En présentiel", `Jusqu’à ${EFFECTIF_SEMINAIRE_MAX} personnes`, "Sur devis"],
    format: `En présentiel, dans vos locaux. Jusqu’à ${EFFECTIF_SEMINAIRE_MAX} participants, en tables de 6 à 8.`,
    metaDescription: `Séminaire IA en présentiel, jusqu’à ${EFFECTIF_SEMINAIRE_MAX} personnes : cadrer les usages, partager la méthode AXION et fédérer toutes vos équipes. Sur devis.`,
  },
  "ia-pour-l-automatisation": {
    h1Court: "Formation IA pour l'automatisation",
    titreAccent: "automatisation",
    metaTitre: "Formation IA pour l’automatisation des tâches · Axion-IA.com",
    metaDescription:
      "Formation IA pour l’automatisation : repérer les tâches répétitives et bâtir une première automatisation sur un cas réel. Sur devis, par groupe.",
  },
  "ia-pour-les-rh": {
    faq: [
      {
        q: "L’IA va-t-elle décider à la place des RH ?",
        r: "Non, et c’est une règle posée dès le premier module : l’IA prépare (rédaction, tri préliminaire, mise en forme), l’humain décide. Aucune décision de recrutement ou d’évaluation n’est déléguée à l’IA : les candidatures sont présynthétisées sous une grille de lecture, sans classement ni score, et chaque relecture humaine est consignée au journal du dossier de poste.",
      },
      {
        q: "Comment sont protégées les données des candidats et des salariés ?",
        r: "En formation, aucune donnée réelle de candidat ou de salarié n’est déposée dans un outil d’IA : les ateliers se font sur un jeu de CV fourni. Vos RH apprennent les trois régimes d’usage des données RH, ce qu’on ne soumet jamais à une IA, et pourquoi pseudonymiser n’est pas anonymiser.",
      },
      {
        q: "L’IA peut-elle répondre à une question de droit social ?",
        r: "Non, l’IA n’est jamais la source d’une réponse de droit social. En formation, vos RH apprennent à ouvrir le texte applicable (convention collective, accord d’entreprise), à le fournir à l’outil pour qu’il reformule le passage utile, puis à citer la source ouverte. Une chasse à l’erreur sur une réponse de l’IA le montre en direct.",
      },
      {
        q: "Faut-il déjà utiliser l’IA pour participer ?",
        r: "Non, aucun prérequis. La formation s’adresse à toute la fonction RH, du débutant complet à l’utilisateur occasionnel qui veut des méthodes fiables. Chacun travaille sur ses propres écrits et repart avec trois usages à installer dans son quotidien, et un dossier de poste utilisable dès la fin de la formation.",
      },
    ],
    enBref: `Axion-IA.com forme vos équipes RH à l’IA, de ${EFFECTIF_MIN} à ${EFFECTIF_MAX} personnes, sur site partout en France ou à distance : rédiger une offre d’emploi, présynthétiser des candidatures sans classement ni score, répondre plus vite. L’IA prépare, l’humain décide. Sur devis.`,
    appui: "Offres, candidatures, réponses : plus vite, sur vos propres dossiers.",
    icones: ["crayon", "dossier", "courrier", "contrat", "equipe", "bouclier"],
    situations: [
      {
        titre: "L’offre d’emploi qu’on repousse",
        detail: "De la fiche de poste à l’annonce publiable.",
      },
      {
        titre: "La pile de candidatures",
        detail: "Une synthèse par dossier, sans classement ni score.",
      },
      {
        titre: "Les candidats jamais recontactés",
        detail: "Une réponse relue plutôt qu’un silence.",
      },
      {
        titre: "La question de droit social",
        detail: "On cite la source ouverte, jamais l’outil.",
      },
      {
        titre: "L’entretien, l’arrivée d’un collaborateur",
        detail: "Trame et support d’accueil, relus à la grille.",
      },
      {
        titre: "Le dossier à pouvoir montrer",
        detail: "Le dossier de poste et son journal de relecture.",
      },
    ],
    modules: [
      "Le cadre avant les CV",
      "Les écrits RH sans donnée personnelle : offres, fiches de poste, communication interne",
      "Candidatures et entretiens",
      "Droit social, fiabilité, ancrage",
    ],
    titreModules: { avant: "Quatre modules pour ", accent: "gagner du temps" },
    avant: "Une pile de candidatures à lire.",
    apres: "Une synthèse par dossier, relue.",
    titreAccent: "répétitives",
    titreAvantApres: { avant: "Des RH ", accent: "allégées" },
    titreSituations: { avant: "Six situations du quotidien ", accent: "RH" },
    titreFaq: { avant: "Questions sur la formation IA ", accent: "RH" },
    titreFin: { avant: "Des RH qui gagnent du ", accent: "temps", apres: " ?" },
  },
};
