/**
 * Ouverture automatique par groupes des pages « apporteur d'affaires » : les groupes et les seuils. Module pur.
 * Les treize pages du plancher sont dans `../interrupteurs.ts`. L'ordre des groupes est l'ordre d'ouverture.
 */
export interface VaguePages {
  nom: string;
  slugs: ReadonlyArray<string>;
}

export const VAGUES_PAGES: ReadonlyArray<VaguePages> = [
  {
    nom: "vague-2",
    slugs: [
      "devenir-apporteur-d-affaires-dans-l-ia",
      "vdi-ou-apporteur-d-affaires",
      "salarie-apporteur-d-affaires",
      "commercial-salarie-ou-apporteur-d-affaires",
      "vrp-ou-apporteur-d-affaires",
      "offre-apporteur-d-affaires-serieuse",
      "agent-commercial-ou-apporteur-d-affaires",
      "apporteur-d-affaires-definition",
      "situations-types-apporteur-d-affaires",
      "situation-type-commercial",
      "situation-type-vdi",
      "situation-type-consultant",
      "situation-type-retraite",
      "situation-type-agent",
    ],
  },
  {
    nom: "vague-3",
    slugs: [
      "commission-fixe-ou-pourcentage-apporteur-d-affaires",
      "situation-type-club",
      "presenter-un-dirigeant-sans-rien-vendre",
      "entreprises-qui-recherchent-des-apporteurs-d-affaires",
      "apporteur-d-affaires-sans-exclusivite",
      "apporteur-d-affaires-sans-demarchage",
      "comparer-les-offres-d-apporteur-d-affaires",
      "travailler-a-la-commission-sans-fixe",
      "apport-d-affaires-complement-de-revenu",
      "apporteur-d-affaires-sans-experience",
      "contact-deja-equipe-prestataire-informatique",
      "parler-d-ia-a-un-dirigeant-que-vous-connaissez",
      "a-quelle-entreprise-proposer-la-journee-ia",
      "etudiant-apporteur-d-affaires",
      "teleprospecteur-apporteur-d-affaires",
      "chef-d-entreprise-apporteur-d-affaires",
    ],
  },
  {
    nom: "vague-4",
    slugs: [
      "travailler-sans-patron-apporteur-d-affaires",
      "artisan-apporteur-d-affaires",
      "commercant-apporteur-d-affaires",
      "commission-pour-recommander-une-journee-d-ia",
      "revendeur-ia-ou-apporteur-d-affaires",
      "trouver-des-entreprises-a-presenter",
      "ce-que-nous-fournissons-aux-apporteurs",
      "prescripteur-definition",
      "pourquoi-un-montant-fixe-et-public",
      "client-rembourse-commission-apporteur-d-affaires",
      "message-pour-presenter-un-dirigeant",
      "ou-devenir-apporteur-d-affaires-en-france",
      "duree-de-reservation-d-une-entreprise-presentee",
      "deux-apporteurs-presentent-la-meme-entreprise",
      "presenter-un-proche-ou-sa-propre-entreprise",
      "dirigeant-pense-que-l-ia-n-est-pas-pour-lui",
    ],
  },
  {
    nom: "vague-5",
    slugs: [
      "secteurs-apporteur-d-affaires",
      "recommander-la-journee-ia-industriel",
      "recommander-la-journee-ia-transporteur",
      "recommander-la-journee-ia-reseau-de-magasins",
      "recommander-la-journee-ia-societe-de-services",
      "recommander-la-journee-ia-grossiste",
      "recommander-la-journee-ia-atelier-d-usinage",
      "recommander-la-journee-ia-agence-immobiliere",
      "recommander-la-journee-ia-organisme-de-formation",
      "recommander-la-journee-ia-entreprise-de-nettoyage",
      "recommander-la-journee-ia-hotelier",
      "recommander-la-journee-ia-agence-de-communication",
      "recommander-la-journee-ia-vente-en-ligne",
      "recommander-la-journee-ia-restaurateur",
      "recommander-la-journee-ia-entreprise-du-batiment",
    ],
  },
  {
    nom: "vague-6",
    slugs: [
      "agence-web-freelance-apporteur-d-affaires",
      "formateur-independant-apporteur-d-affaires",
      "assistante-independante-apporteur-d-affaires",
      "reconversion-apporteur-d-affaires",
      "mandataire-immobilier-apporteur-d-affaires",
      "recruteur-consultant-rh-apporteur-d-affaires",
      "coach-de-dirigeants-apporteur-d-affaires",
      "ancien-banquier-apporteur-d-affaires",
      "temps-partage-apporteur-d-affaires",
      "courtier-energie-telecoms-apporteur-d-affaires",
    ],
  },
  {
    nom: "vague-7",
    slugs: [
      "vivre-de-l-apport-d-affaires",
      "courtier-assurance-apporteur-d-affaires",
      "creer-une-micro-entreprise-apporteur-d-affaires",
      "facturer-une-commission-d-apporteur-d-affaires",
      "contrat-apporteur-d-affaires-clause-par-clause",
      "glossaire-apporteur-d-affaires",
      "accord-du-dirigeant-avant-de-donner-son-contact",
      "code-ape-apporteur-d-affaires",
      "impot-sur-les-commissions-d-apporteur-d-affaires",
      "assurance-et-responsabilite-apporteur-d-affaires",
    ],
  },
  {
    nom: "vague-8",
    slugs: [
      "fonctionnaire-apporteur-d-affaires",
      "demandeur-d-emploi-apporteur-d-affaires",
      "parler-de-l-offre-sur-les-reseaux-sociaux",
      "recommander-la-journee-ia-cabinet-dentaire",
      "recommander-la-journee-ia-cabinet-d-avocats",
      "recommander-la-journee-ia-viticulteur",
      "recommander-la-journee-ia-aide-a-domicile",
      "recommander-la-journee-ia-etude-notariale",
      "recommander-la-journee-ia-cooperative-agricole",
      "recommander-la-journee-ia-association",
      "recommander-la-journee-ia-mairie",
      "recommander-la-journee-ia-federation",
    ],
  },
];

/** Ne s'ouvre JAMAIS, même si la base le demande. */
export const JAMAIS_OUVERTES: ReadonlyArray<string> = ["primes-et-challenges-apporteur-d-affaires"];

/** Retrait d'urgence par le code (puis mise en ligne) : le bouton « Arrêter » ne ferme rien. */
export const RETIREES: ReadonlyArray<string> = [];

/** Versions de contrat pour lesquelles les pages ont été écrites. */
export const CONTRATS_COMPATIBLES: ReadonlyArray<string> = ["2.11"];

export const SEUILS = {
  minJoursV2: 3,
  indexeesV2: 4,
  exploreesV2: 10,
  minJours: 4,
  partExploree: 0.5,
  partIndexee: 0.4,
  repliJours: 14,
  sansMesureJours: 3,
  alerteJours: 21,
} as const;
