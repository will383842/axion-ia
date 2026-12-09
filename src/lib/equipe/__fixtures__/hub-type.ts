/** Fixtures F2 (hubs par type) : données fictives. */
import type { MembrePublic } from "../depuis-membre";
import type { TypeCollaborateur } from "../types-collaborateur";

const BIO =
  "Je rencontre des dirigeants et je les aide à voir où l'IA leur fait gagner du temps, chaque semaine, dans leur atelier ou leur bureau. ".repeat(
    4,
  );

/** Fiche publiée ET indexable : vraie photo avec accord + 3 éléments propres (présentation, compétences, site). */
export const indexable = (p: Partial<MembrePublic> & { slug: string }): MembrePublic => ({
  category: "apporteur",
  firstName: p.slug.split("-")[0]!.charAt(0).toUpperCase() + p.slug.split("-")[0]!.slice(1),
  organizationName: null,
  jobTitle: "Je fais connaître Axion-IA.com aux dirigeants",
  headline: "Une ligne courte.",
  bioMd: BIO,
  skills: ["BTP", "Négoce", "Industrie"],
  languages: [],
  categoryAnswers: null,
  questionnaireVersion: null,
  linkedinUrl: null,
  websiteUrl: "https://exemple.invalid/",
  citySlug: null,
  afficherVille: true,
  departmentCode: "69",
  locationLabel: "Lyon (69)",
  latitude: 45.76,
  longitude: 4.84,
  showOnMap: true,
  photoKind: "reelle",
  photoUrl256: "/api/equipe/photo/abc-256.webp",
  photoUrl1024: "/api/equipe/photo/abc-1024.webp",
  photoAlt: "Portrait",
  photoConsentAt: new Date("2026-11-01"),
  linkedinConsentAt: null,
  publishedAt: new Date("2026-11-01"),
  updatedAt: new Date("2026-11-02"),
  ...p,
});

export const TYPE_APPORTEUR: TypeCollaborateur = {
  slug: "apporteur",
  hubSlug: "mise-en-relation",
  libelleInterne: "Apporteur d'affaires",
  libellePublic: "Mise en relation",
  titreHub: "Les collaborateurs d’Axion-IA.com qui vous mettent en relation",
  phraseHub: "Ils vous présentent à Axion-IA.com, qui réalise la mission.",
  faq: [{ question: "Que fait un collaborateur ?", reponse: "Il vous présente à Axion-IA.com." }],
  jetonCouleur: "ochre",
  forme: "losange",
  ordre: 20,
  actif: true,
};
