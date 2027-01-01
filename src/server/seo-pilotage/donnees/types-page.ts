/**
 * Type de page d'après le chemin. Module PUR.
 *
 * `site-explorer/categories.ts` n'a ni faq, ni guide, ni actualité : cette table par
 * préfixe de segment est écrite une fois ici. Le test `types-page.spec.ts` la confronte à
 * `categorizeRoute` pour qu'elle ne diverge jamais.
 */

export const TYPES_PAGE = [
  "article",
  "actualite",
  "guide",
  "ville",
  "offre",
  "faq",
  "institutionnel",
  "conversion",
  "galerie",
  "tour_france",
  "apporteur",
  "emploi",
  "avis",
  "equipe",
  "legal",
  "accueil",
  "journee_ia",
  "video",
  "outil",
  "autre",
] as const;

export type TypePage = (typeof TYPES_PAGE)[number];

/** Premier segment (après la langue) → type. Segment exact, jamais un simple préfixe de texte. */
const PAR_SEGMENT: Readonly<Record<string, TypePage>> = {
  // Contenu éditorial
  blog: "article",
  connaissances: "article",
  ressources: "article",
  glossaire: "article",
  "cas-concrets": "article",
  comparaisons: "article",
  actualites: "actualite",
  guides: "guide",
  presse: "institutionnel",
  "ils-parlent-de-nous": "institutionnel",
  // Aide
  faq: "faq",
  "centre-aide": "faq",
  // Villes
  implantations: "ville",
  // Offres (catégorie « commercial »)
  audit: "offre",
  interventions: "offre",
  implementation: "offre",
  "un-a-un": "offre",
  "sites-web-augmentes": "offre",
  // Institutionnel (catégories « transversal » et « legal »)
  "a-propos": "institutionnel",
  methodologie: "institutionnel",
  "stack-ia": "institutionnel",
  "guide-ia": "institutionnel",
  roi: "institutionnel",
  tarifs: "institutionnel",
  transparence: "institutionnel",
  "charte-editoriale": "institutionnel",
  corrections: "institutionnel",
  "sous-processeurs": "institutionnel",
  recherche: "institutionnel",
  // Conversion
  contact: "conversion",
  "demande-devis": "conversion",
  reserver: "conversion",
  appel: "conversion",
  booking: "conversion",
  // Galerie
  galerie: "galerie",
  "affiches-ia": "galerie",
  // Sections réelles classées « autre » par categories.ts : offres
  formations: "offre",
  catalogue: "offre",
  secteurs: "offre",
  pour: "offre",
  "ce-que-l-ia-fait": "offre",
  "certification-qualiopi": "offre",
  "prix-audit-ia": "offre",
  // Contenu et institutionnel
  podcast: "article",
  livres: "article",
  "observatoire-ia": "article",
  // Lot 27 : types propres (mesurés à part au lieu de « autre » ou « institutionnel »).
  "tour-france-ia": "tour_france",
  "apporteur-affaires": "apporteur",
  "apporteur-affaires-independant-formation-ia-entreprise": "apporteur",
  "devenir-commercial-ia": "apporteur",
  carrieres: "emploi",
  candidature: "emploi",
  indeed: "emploi",
  leboncoin: "emploi",
  avis: "avis",
  equipe: "equipe",
  "journee-ia": "journee_ia",
  videos: "video",
  simulateur: "outil",
  diagnostic: "outil",
  cartographie: "outil",
  "visibilite-entreprise": "outil",
  "verifier-attestation": "outil",
  "memo-isere": "institutionnel",
  // Légal
  "mentions-legales": "legal",
  "conditions-generales": "legal",
  "politique-confidentialite": "legal",
  "politique-deplacement": "legal",
  cookies: "legal",
  "preferences-cookies": "legal",
  rgpd: "legal",
  accessibilite: "legal",
  "mes-donnees": "legal",
  desabonnement: "legal",
  robot: "legal",
  confirmation: "legal",
  reclamations: "legal",
  "reglement-interieur": "legal",
};

/** Chemin déjà normalisé (voir `normaliserChemin`). Sans langue : le chemin est lu tel quel. */
export function typePageDepuisChemin(chemin: string): TypePage {
  const segments = chemin.toLowerCase().split("/").filter(Boolean);
  if (segments[0] === "fr" || segments[0] === "en") segments.shift();
  // Home (`/`, `/fr`) : type propre « accueil » (lot 27).
  if (segments.length === 0) return "accueil";
  // Pages ville × service, rangées en « villes » par categories.ts.
  const type = PAR_SEGMENT[segments[0]!] ?? "autre";
  if (type === "offre" && segments.includes("par-ville")) return "ville";
  return type;
}
