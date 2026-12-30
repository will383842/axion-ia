/**
 * Quelle grande scène pour quelle page. Une ligne par page, jamais deux fois la même scène : le test
 * `scenes-humaines.spec.tsx` le garde. La première personne est l'apporteur, la seconde est celle qu'il rencontre.
 */
const LIEUX = {
  cafe: "devant un café",
  bureau: "dans un bureau lumineux",
  atelier: "devant un atelier",
  quai: "sur un quai de livraison",
  vignes: "au milieu des vignes",
  magasin: "dans un magasin",
  reunion: "dans une salle de réunion",
  mairie: "devant une mairie",
  chantier: "devant un chantier",
  club: "dans une salle de club d'affaires",
  route: "au bord d'une route de campagne",
  cabinet: "dans un cabinet",
  studio: "dans un studio de création",
  gare: "dans une gare",
  marche: "sur un marché",
  campus: "devant un campus",
} as const;

const PERSONNES = {
  ancien: "un homme aux cheveux gris",
  ancienne: "une femme aux cheveux gris",
  sage: "un homme âgé à lunettes",
  dirigeante: "une dirigeante",
  dirigeant: "un dirigeant",
  jeune: "un jeune homme",
  etudiante: "une jeune femme",
  collegue: "un homme en chemise claire",
  conseillere: "une conseillère",
  voisin: "un homme à lunettes",
  artisane: "une artisane en tablier",
  commercant: "un commerçant en tablier",
} as const;

const POSES = {
  table: "parlent autour d'un café",
  main: "se serrent la main",
  flyer: "regardent un flyer ensemble",
} as const;

export type Decor = keyof typeof LIEUX;
export type NomPersonne = keyof typeof PERSONNES;
export type Pose = keyof typeof POSES;

export interface SceneDePage {
  decor: Decor;
  pose: Pose;
  a: NomPersonne;
  b: NomPersonne;
}

type Ligne = readonly [Decor, Pose, NomPersonne, NomPersonne];

// prettier-ignore
export const SCENES_HUMAINES: Readonly<Record<string, Ligne>> = {
  "accord-du-dirigeant-avant-de-donner-son-contact": ["bureau", "main", "voisin", "dirigeante"],
  "agence-web-freelance-apporteur-d-affaires": ["studio", "table", "jeune", "dirigeante"],
  "agent-commercial-ou-apporteur-d-affaires": ["route", "main", "dirigeant", "conseillere"],
  "ancien-banquier-apporteur-d-affaires": ["bureau", "table", "ancien", "dirigeante"],
  "apport-d-affaires-complement-de-revenu": ["cafe", "flyer", "collegue", "dirigeante"],
  "apporteur-d-affaires-definition": ["reunion", "main", "collegue", "dirigeante"],
  "apporteur-d-affaires-sans-demarchage": ["cafe", "table", "voisin", "dirigeant"],
  "apporteur-d-affaires-sans-exclusivite": ["gare", "main", "jeune", "dirigeant"],
  "apporteur-d-affaires-sans-experience": ["campus", "main", "jeune", "dirigeante"],
  "a-quelle-entreprise-proposer-la-journee-ia": ["quai", "flyer", "conseillere", "dirigeant"],
  "artisan-apporteur-d-affaires": ["magasin", "flyer", "artisane", "dirigeant"],
  "assistante-independante-apporteur-d-affaires": ["bureau", "table", "etudiante", "dirigeant"],
  "assurance-et-responsabilite-apporteur-d-affaires": ["cabinet", "table", "dirigeante", "sage"],
  "ce-que-nous-fournissons-aux-apporteurs": ["reunion", "flyer", "conseillere", "jeune"],
  "chef-d-entreprise-apporteur-d-affaires": ["club", "table", "dirigeant", "dirigeante"],
  "client-rembourse-commission-apporteur-d-affaires": ["cabinet", "main", "collegue", "conseillere"],
  "club-d-affaires-apporteur-d-affaires": ["club", "main", "conseillere", "dirigeant"],
  "coach-de-dirigeants-apporteur-d-affaires": ["bureau", "table", "ancienne", "dirigeant"],
  "code-ape-apporteur-d-affaires": ["mairie", "flyer", "jeune", "conseillere"],
  "combien-gagne-un-apporteur-d-affaires": ["bureau", "main", "dirigeante", "dirigeant"],
  "comment-fonctionne-l-apport-d-affaires": ["route", "flyer", "jeune", "dirigeante"],
  "commercant-apporteur-d-affaires": ["magasin", "main", "commercant", "dirigeante"],
  "commercial-independant-apporteur-d-affaires": ["route", "main", "collegue", "dirigeante"],
  "commercial-salarie-ou-apporteur-d-affaires": ["gare", "table", "collegue", "etudiante"],
  "commission-fixe-ou-pourcentage-apporteur-d-affaires": ["reunion", "table", "voisin", "conseillere"],
  "commission-pour-recommander-une-journee-d-ia": ["cafe", "main", "etudiante", "dirigeant"],
  "comparer-les-offres-d-apporteur-d-affaires": ["cabinet", "flyer", "etudiante", "collegue"],
  "consultant-apporteur-d-affaires": ["reunion", "table", "sage", "dirigeante"],
  "contact-deja-equipe-prestataire-informatique": ["bureau", "flyer", "collegue", "dirigeant"],
  "contrat-apporteur-d-affaires-clause-par-clause": ["cabinet", "table", "etudiante", "sage"],
  "courtier-assurance-apporteur-d-affaires": ["cabinet", "main", "voisin", "dirigeante"],
  "courtier-energie-telecoms-apporteur-d-affaires": ["quai", "main", "jeune", "dirigeant"],
  "creer-une-micro-entreprise-apporteur-d-affaires": ["marche", "flyer", "etudiante", "conseillere"],
  "demandeur-d-emploi-apporteur-d-affaires": ["gare", "table", "collegue", "conseillere"],
  "deux-apporteurs-presentent-la-meme-entreprise": ["club", "flyer", "collegue", "etudiante"],
  "devenir-apporteur-d-affaires-dans-l-ia": ["studio", "main", "collegue", "conseillere"],
  "dirigeant-pense-que-l-ia-n-est-pas-pour-lui": ["atelier", "table", "jeune", "dirigeant"],
  "duree-de-reservation-d-une-entreprise-presentee": ["quai", "table", "etudiante", "voisin"],
  "entreprises-qui-recherchent-des-apporteurs-d-affaires": ["bureau", "main", "jeune", "conseillere"],
  "etudiant-apporteur-d-affaires": ["campus", "table", "etudiante", "dirigeant"],
  "facturer-une-commission-d-apporteur-d-affaires": ["bureau", "flyer", "conseillere", "ancien"],
  "fonctionnaire-apporteur-d-affaires": ["mairie", "table", "voisin", "conseillere"],
  "formateur-independant-apporteur-d-affaires": ["campus", "table", "sage", "dirigeante"],
  "glossaire-apporteur-d-affaires": ["cabinet", "table", "jeune", "ancienne"],
  "impot-sur-les-commissions-d-apporteur-d-affaires": ["mairie", "main", "commercant", "conseillere"],
  "la-journee-ia-ce-que-vous-recommandez": ["atelier", "main", "conseillere", "dirigeant"],
  "mandataire-immobilier-apporteur-d-affaires": ["route", "table", "conseillere", "dirigeant"],
  "message-pour-presenter-un-dirigeant": ["gare", "flyer", "dirigeante", "collegue"],
  "offre-apporteur-d-affaires-independant": ["marche", "main", "collegue", "dirigeante"],
  "offre-apporteur-d-affaires-serieuse": ["cabinet", "main", "dirigeante", "ancien"],
  "ou-devenir-apporteur-d-affaires-en-france": ["route", "flyer", "ancienne", "collegue"],
  "parler-de-l-offre-sur-les-reseaux-sociaux": ["studio", "flyer", "etudiante", "jeune"],
  "parler-d-ia-a-un-dirigeant-que-vous-connaissez": ["cafe", "table", "collegue", "dirigeante"],
  "pourquoi-un-montant-fixe-et-public": ["marche", "table", "commercant", "conseillere"],
  "prescripteur-definition": ["cafe", "main", "sage", "dirigeante"],
  "presenter-un-dirigeant-sans-rien-vendre": ["gare", "main", "ancienne", "dirigeant"],
  "presenter-un-proche-ou-sa-propre-entreprise": ["marche", "main", "etudiante", "artisane"],
  "prestataire-informatique-apporteur-d-affaires": ["bureau", "main", "collegue", "dirigeante"],
  "primes-et-challenges-apporteur-d-affaires": ["club", "main", "jeune", "etudiante"],
  "questions-apporteur-d-affaires": ["cafe", "table", "etudiante", "conseillere"],
  "qui-peut-devenir-apporteur-d-affaires": ["marche", "table", "ancienne", "jeune"],
  "recommander-la-journee-ia-agence-de-communication": ["studio", "table", "conseillere", "jeune"],
  "recommander-la-journee-ia-agence-immobiliere": ["bureau", "flyer", "etudiante", "dirigeante"],
  "recommander-la-journee-ia-aide-a-domicile": ["mairie", "main", "ancienne", "dirigeante"],
  "recommander-la-journee-ia-association": ["club", "table", "ancien", "conseillere"],
  "recommander-la-journee-ia-atelier-d-usinage": ["atelier", "main", "voisin", "dirigeante"],
  "recommander-la-journee-ia-cabinet-d-avocats": ["cabinet", "table", "voisin", "dirigeante"],
  "recommander-la-journee-ia-cabinet-dentaire": ["cabinet", "main", "etudiante", "dirigeant"],
  "recommander-la-journee-ia-cooperative-agricole": ["vignes", "table", "voisin", "dirigeante"],
  "recommander-la-journee-ia-entreprise-de-nettoyage": ["bureau", "main", "ancien", "dirigeante"],
  "recommander-la-journee-ia-entreprise-du-batiment": ["chantier", "main", "voisin", "dirigeante"],
  "recommander-la-journee-ia-etude-notariale": ["cabinet", "flyer", "ancien", "conseillere"],
  "recommander-la-journee-ia-federation": ["reunion", "main", "ancienne", "dirigeant"],
  "recommander-la-journee-ia-grossiste": ["quai", "main", "commercant", "dirigeante"],
  "recommander-la-journee-ia-hotelier": ["cafe", "main", "ancienne", "conseillere"],
  "recommander-la-journee-ia-industriel": ["atelier", "main", "ancien", "dirigeante"],
  "recommander-la-journee-ia-mairie": ["mairie", "main", "voisin", "dirigeante"],
  "recommander-la-journee-ia-organisme-de-formation": ["campus", "main", "sage", "conseillere"],
  "recommander-la-journee-ia-reseau-de-magasins": ["magasin", "table", "conseillere", "dirigeant"],
  "recommander-la-journee-ia-restaurateur": ["cafe", "main", "dirigeant", "artisane"],
  "recommander-la-journee-ia-societe-de-services": ["reunion", "table", "dirigeante", "collegue"],
  "recommander-la-journee-ia-transporteur": ["quai", "main", "collegue", "dirigeant"],
  "recommander-la-journee-ia-vente-en-ligne": ["studio", "main", "jeune", "etudiante"],
  "recommander-la-journee-ia-viticulteur": ["vignes", "main", "ancien", "artisane"],
  "reconversion-apporteur-d-affaires": ["gare", "main", "dirigeante", "sage"],
  "recruteur-consultant-rh-apporteur-d-affaires": ["reunion", "main", "conseillere", "collegue"],
  "retraite-apporteur-d-affaires": ["cafe", "table", "ancien", "dirigeante"],
  "revendeur-ia-ou-apporteur-d-affaires": ["magasin", "flyer", "collegue", "jeune"],
  "salarie-apporteur-d-affaires": ["gare", "flyer", "collegue", "conseillere"],
  "secteurs-apporteur-d-affaires": ["marche", "main", "dirigeant", "commercant"],
  "simulateur-commission-apporteur-d-affaires": ["bureau", "table", "jeune", "collegue"],
  "siren-apporteur-d-affaires": ["mairie", "flyer", "artisane", "conseillere"],
  "situations-types-apporteur-d-affaires": ["club", "flyer", "ancienne", "jeune"],
  "situation-type-agent": ["route", "table", "dirigeante", "dirigeant"],
  "situation-type-club": ["club", "table", "sage", "dirigeante"],
  "situation-type-commercial": ["route", "flyer", "dirigeant", "dirigeante"],
  "situation-type-consultant": ["reunion", "flyer", "sage", "dirigeant"],
  "situation-type-retraite": ["cafe", "main", "ancien", "voisin"],
  "situation-type-vdi": ["magasin", "table", "artisane", "dirigeante"],
  "teleprospecteur-apporteur-d-affaires": ["studio", "table", "collegue", "etudiante"],
  "temps-partage-apporteur-d-affaires": ["gare", "table", "conseillere", "voisin"],
  "travailler-a-la-commission-sans-fixe": ["marche", "table", "jeune", "dirigeante"],
  "trouver-des-entreprises-a-presenter": ["chantier", "flyer", "etudiante", "dirigeant"],
  "vdi-ou-apporteur-d-affaires": ["magasin", "main", "artisane", "conseillere"],
  "vivre-de-l-apport-d-affaires": ["vignes", "flyer", "collegue", "dirigeante"],
  "vrp-ou-apporteur-d-affaires": ["route", "main", "voisin", "jeune"],
  "travailler-sans-patron-apporteur-d-affaires": ["marche", "main", "artisane", "dirigeant"],
};

const SECOURS: Ligne = ["cafe", "table", "voisin", "dirigeante"];

export function sceneDe(slug: string): SceneDePage {
  const [decor, pose, a, b] = SCENES_HUMAINES[slug] ?? SECOURS;
  return { decor, pose, a, b };
}

/** Le texte lu par les lecteurs d'écran et par Google. */
export function libelleDeScene({ decor, pose, a, b }: SceneDePage): string {
  const phrase = `${PERSONNES[a]} et ${PERSONNES[b]} ${POSES[pose]}, ${LIEUX[decor]}`;
  return `Dessin : ${phrase}`;
}
