/**
 * Textes du Guide IA entreprise v2027 (maquette `26-aiact-guide-simulateur/maquette-guide-ia.html`, 16/12/2026).
 *
 * Les FAITS du guide (titre, nombre de pages, aperçus, 13 outils, sommaire réel, sources, FAQ) sont LUS dans
 * `content/guide-ia-page.ts` et `content/guide-ia.ts` : la page nouvelle et l'ancienne ne peuvent pas diverger sur ce que
 * contient le PDF. Seuls les textes propres à la maquette sont écrits ici. Aucun prix, aucune durée, aucun résultat.
 */
import { GUIDE_IA_PAGES } from "@/content/guide-ia";
import {
  APERCU_DIMENSIONS,
  COUVERTURE_GUIDE,
  NOM_GUIDE,
  textesPageGuide,
} from "@/content/guide-ia-page";

const T = textesPageGuide("fr");

/** Apostrophe typographique, comme le reste du texte de la maquette (la source du guide écrit une apostrophe droite). */
const typo = (s: string): string => s.replace(/'/g, "’");

export const CLE_PAGE = "guide-ia" as const;
export const CHEMIN = "/guide-ia";
export const ANCRE_FORMULAIRE = "recevoir";

/** Titre et description : ceux de la page actuelle (conservés, FICHE-SEO), jamais retapés. */
export const TITRE_META = T.meta.title;
export const DESCRIPTION_META = T.meta.description;

/** Date de dernière révision du contenu de la page (maquette du 19/12) : affichée ET dans le JSON-LD. */
export const DATE_MAJ_ISO = "2026-12-16";

export const NOM = NOM_GUIDE.fr;
export const PAGES = GUIDE_IA_PAGES;
export { APERCU_DIMENSIONS, COUVERTURE_GUIDE };
export const ALT_COUVERTURE = typo(T.hero.altCouverture);

/**
 * H1 de la maquette du 19/12 : « Guide IA entreprise : où l'IA vous fait gagner » (le titre « · 40 pages » de la source
 * partagée `guide-ia-page.ts` reste celui de l'ancienne page ; il n'est pas modifié ici).
 */
export const H1 = { avant: "Guide IA entreprise : où l’IA ", accent: "vous fait gagner" } as const;

export const SOUS_TITRE = `${PAGES} pages gratuites pour décider avant d’investir.`;

export const EN_BREF =
  `Axion-IA.com publie le ${NOM}, un PDF gratuit de ${PAGES} pages (septembre 2026) pour décider avant de déployer l’IA : ` +
  `usages, coûts réels, données, AI Act, retour sur investissement et ${T.outils.liste.length} outils à recopier.`;

export const FIL = [
  { nom: "Accueil", href: "/" },
  { nom: NOM, href: CHEMIN },
] as const;

/** Quatre pages sur 40 : légendes courtes de la maquette ; page, fichier et texte alternatif lus dans la source. */
const LEGENDES: Record<number, string> = {
  5: "L’essentiel en une page",
  15: "Les usages par fonction",
  27: "La gouvernance selon votre taille",
  38: "La check-list « Prêt à déployer »",
};
export const APERCUS = T.apercu.pages.map((p) => ({
  page: p.page,
  src: p.src,
  alt: typo(p.alt),
  legende: LEGENDES[p.page] ?? p.titre,
}));

/** Les 13 outils (maquette du 19/12) : 4 visibles d’emblée, 9 repliés. Pages = celles du PDF. */
export const OUTILS = [
  { titre: "La consigne en 5 éléments", page: 7 },
  { titre: "Exercice : tracer votre frontière", page: 9 },
  { titre: "Grille du coût total sur 3 ans", page: 20 },
  { titre: "10 questions à poser à un fournisseur", page: 21 },
  { titre: "Feu tricolore des données", page: 23 },
  { titre: "Charte d’usage de l’IA en 12 règles", page: 26 },
  { titre: "Registre des usages de l’IA", page: 27 },
  { titre: "Fiche de mesure", page: 30 },
  { titre: "Grille de priorisation à 5 critères", page: 31 },
  { titre: "Fiche projet d’une page", page: 32 },
  { titre: "Qui relit quoi", page: 36 },
  { titre: "Auto-diagnostic des 8 écueils", page: 37 },
  { titre: "Check-list en 30 points", page: 38 },
] as const;
export const OUTILS_VISIBLES = OUTILS.slice(0, 4);
export const OUTILS_AUTRES = OUTILS.slice(4);

/** Sommaire réel (p. 3 du PDF), textes de la maquette du 19/12 : quatre parties visibles, les autres repliées. */
export const CHAPITRES = [
  {
    numero: "01",
    titre: "Comprendre l’IA générative en 2026",
    page: 6,
    fin: 9,
    parties: [
      "Un modèle de langage, sans jargon",
      "La frontière irrégulière",
      "Hallucinations : deux cas réels",
      "Les familles d’outils en 2026",
      "Où en sont les entreprises",
      "Votre point de départ réaliste",
    ],
  },
  {
    numero: "02",
    titre:
      "Usages éprouvés : assistant de site, lecture de documents, réponses à partir de vos documents, assistants qui agissent",
    page: 10,
    fin: 16,
    parties: [
      "Assistants et chatbots",
      "OCR et documents",
      "RAG : interroger vos documents",
      "Agents et automatisation",
      "Matrice des usages par fonction",
      "Ce qui change selon votre taille",
    ],
  },
  {
    numero: "03",
    titre: "Coûts réels : OpenAI, open-source, sur mesure",
    page: 17,
    fin: 21,
    parties: [
      "Trois modèles de coût et les abonnements",
      "L’API : payer à l’usage",
      "Open-weight et sur mesure",
      "Le coût total de possession",
      "Acheter, assembler ou construire",
      "Dix questions avant de signer",
    ],
  },
  {
    numero: "04",
    titre: "Gouvernance des données et souveraineté UE",
    page: 22,
    fin: 27,
    parties: [
      "Données et RGPD en pratique",
      "Souveraineté : CLOUD Act, hébergement UE",
      "L’AI Act en clair",
      "Charte d’usage de l’IA",
      "Gouvernance selon votre taille",
    ],
  },
  {
    numero: "05",
    titre: "ROI : mesurer, et par quoi commencer",
    page: 28,
    fin: 33,
    parties: [
      "Ce que l’IA rapporte, comparé à ce qu’elle coûte",
      "Indicateurs et base de référence",
      "Prioriser : matrice impact / effort",
      "Feuille de route 90 jours",
      "Former, financer, adapter à sa taille",
    ],
  },
  {
    numero: "06",
    titre: "Écueils fréquents : 8 anti-patterns",
    page: 34,
    fin: 37,
    parties: [
      "Cadrer : écueils 1 à 3",
      "Déployer : écueils 4 à 6",
      "Piloter : écueils 7 et 8",
      "Votre auto-diagnostic",
    ],
  },
  {
    numero: "+",
    titre: "Boîte à outils",
    page: 38,
    fin: 40,
    parties: [
      "Check-list « Prêt à déployer »",
      "Glossaire et ressources officielles",
      "Et maintenant ?",
    ],
  },
] as const;
export const CHAPITRES_VISIBLES = CHAPITRES.slice(0, 4);
export const CHAPITRES_AUTRES = CHAPITRES.slice(4);

/** Quatre parcours selon la taille ou la structure (maquette du 19/12). Aucune durée de lecture. */
export const PROFILS = [
  {
    nom: "TPE",
    effectif: "Une petite équipe",
    lundi: "Mêmes pages, en plus court : le feu des données et la charte suffisent pour commencer.",
  },
  {
    nom: "PME",
    effectif: "Une ou deux équipes",
    lundi:
      "Chronométrez trois tâches répétitives d’une même équipe, testez-les, puis lancez un premier essai de 90 jours sur la meilleure.",
  },
  {
    nom: "PME structurée",
    effectif: "Plusieurs services",
    lundi:
      "Faites l’inventaire de l’IA de l’ombre (les usages non déclarés), direction par direction, puis chiffrez deux tâches précises.",
  },
  {
    nom: "Association, collectivité",
    effectif: "salariés, agents ou bénévoles",
    lundi:
      "Triez vos premiers essais : indicateur, valeur de départ, date de décision, coût complet. Gardez ceux qui ont un indicateur et une date.",
  },
] as const;

/**
 * Quatre gages : titres et phrases de la maquette du 19/12 (la source partagée garde les siens pour l'ancienne page).
 * Pas de « garanti » : « ni résultats annoncés ». La date de mise à jour du guide reste celle de la source.
 */
export const GAGES = [
  {
    titre: "Sourcé",
    texte:
      "Chaque chiffre renvoie à sa source publique : Insee, études publiées, textes officiels européens.",
  },
  {
    titre: "Daté",
    texte: "Informations à jour au 23 septembre 2026. Le guide est revu tous les six mois.",
  },
  {
    titre: "Honnête",
    texte:
      "Des informations générales, pas un conseil juridique. Les exemples de calcul sont illustratifs : ni références clients, ni résultats annoncés.",
  },
  {
    titre: "Libre",
    texte: "Reproduction et diffusion autorisées, en tout ou partie, en citant la source.",
  },
] as const;

export const FICHE = [
  ["Titre", "Guide IA entreprise 2026"] as const,
  ["Édition", "Septembre 2026 · version 1"] as const,
  ["Rythme", "Mise à jour semestrielle"] as const,
  ["Éditeur", "Axion-IA.com · France"] as const,
  ["Format", "PDF · 40 pages · en français"] as const,
  ["Accès", "Gratuit, envoyé par e-mail"] as const,
];
export const SOURCES = [
  {
    libelle: "Insee, Insee Première n° 2120, juillet 2026 (données 2025)",
    href: "https://www.insee.fr/fr/statistiques/9025878",
  },
  {
    libelle: "Règlement (UE) 2024/1689 sur l’intelligence artificielle (AI Act)",
    href: "https://eur-lex.europa.eu/eli/reg/2024/1689/oj",
  },
  { libelle: "Dell’Acqua et al., Harvard Business School / BCG, 2023" },
  {
    libelle: "Brynjolfsson et al., « Generative AI at Work », Quarterly Journal of Economics, 2025",
  },
  { libelle: "MIT NANDA, « The GenAI Divide », juillet 2025 (résultats préliminaires)" },
];

export const FAQ_VISIBLES = [
  {
    q: "Le guide est-il vraiment gratuit ?",
    r: "Oui. Il vous est envoyé par e-mail dès que vous indiquez votre adresse. Avec une adresse professionnelle, vous recevez aussi 1 à 2 e-mails par mois, à chaque nouveauté utile, dont vous pouvez vous désinscrire en un clic ; avec une adresse personnelle, seulement si vous cochez la case.",
  },
  {
    q: "Faut-il une adresse e-mail professionnelle ?",
    r: "Non. Toute adresse convient, professionnelle ou personnelle.",
  },
  {
    q: "Pourquoi demander mon e-mail ?",
    r: "Pour vous envoyer le guide : l’e-mail contient votre lien de téléchargement. Quand vous ouvrez le guide depuis l’e-mail, votre adresse est aussi enregistrée dans notre outil de suivi de la relation client ; vous pouvez vous y opposer à tout moment. Détails : lien Confidentialité du formulaire.",
  },
  {
    q: "Je n’ai rien reçu. Que faire ?",
    r: "Regardez dans les indésirables et dans l’onglet Promotions : l’e-mail part dans les minutes qui suivent votre demande. Toujours rien ? Vérifiez l’adresse saisie et refaites la demande sur cette page, ou écrivez à contact@axion-ia.com.",
  },
  {
    q: "Puis-je le partager avec mes équipes ?",
    r: "Oui. La reproduction et la diffusion sont autorisées, en tout ou partie, à condition de citer la source : « Axion-IA.com, Guide IA entreprise 2026 ».",
  },
  {
    q: "Le guide est-il mis à jour ?",
    r: "Oui, tous les six mois. Cette édition date de septembre 2026 ; ses informations sont à jour au 23 septembre 2026.",
  },
];
export const FAQ_D_EMBLEE = 3;

export const SUITE = {
  titre: { avant: "De la lecture à ", accent: "l’action" },
  score: {
    titre: "Le Score IA",
    texte:
      "Un questionnaire gratuit, sans inscription, pour situer votre maturité et repérer vos premiers usages.",
    lien: "Faire le questionnaire",
    href: "/diagnostic",
  },
  appel: {
    titre: "En parler",
    texte:
      "Un échange, en visio ou par téléphone, gratuit et sans engagement, sur votre situation, vos priorités ou vos premiers essais en cours.",
  },
  liens: [
    { href: "/roi", libelle: "Le simulateur de gains" },
    { href: "/faq/ai-act-2026", libelle: "AI Act : ce qui concerne votre entreprise" },
  ],
} as const;

export const BARRE = T.barre;
