// Offres publiées sans lieu exploitable : aucun JobPosting n'est émis (P-dc-6), l'alerte et le
// compteur ne servent qu'à le faire savoir. Alerte et compteur sont sous JSONLD_VALIDATEUR_ENABLED
// (lecture brute de process.env, défaut coupé), la suppression du JSON-LD, elle, est inconditionnelle.
import { prisma } from "@/lib/prisma";
import type { JobOffer } from "../../../prisma/generated/client";

/** Champs lus par le compteur ; la lecture « mission freelance » (domaine Qualiopi) est injectée. */
export type OffreLue = {
  workMode: JobOffer["workMode"];
  city: string | null;
  jobLocations: unknown;
  slug: string;
  titleFr: string;
  employmentType: JobOffer["employmentType"];
  secondaryEmploymentType: JobOffer["secondaryEmploymentType"];
  natureCollaboration: JobOffer["natureCollaboration"];
};

type OffreLieu = Pick<JobOffer, "workMode" | "city" | "jobLocations">;

/**
 * Prédicat de lieu PARTAGÉ (constructeur JobPosting, signalement Google Indexing, compteur) :
 * `true` si `buildJobPostingJsonLd` peut rendre un lieu pour cette offre. Même ordre que lui :
 * lieux multiples avec ville (jamais pour une mission freelance), sinon à distance, sinon ville.
 * Une mission freelance non distante, avec `jobLocations` mais sans `city`, n'a donc pas de lieu.
 */
export function offreAUnLieu(
  offer: OffreLieu,
  options: { readonly formateurFreelance?: boolean } = {},
): boolean {
  if (
    !options.formateurFreelance &&
    Array.isArray(offer.jobLocations) &&
    (offer.jobLocations as Array<{ city?: string } | null>).some((l) => l?.city)
  ) {
    return true;
  }
  if (offer.workMode === "remote") return true;
  return Boolean(offer.city);
}

export function isJsonLdValidateurEnabled(): boolean {
  return process.env.JSONLD_VALIDATEUR_ENABLED === "true";
}

/** Écrit l'alerte dans les journaux (drapeau requis) ; ne journalise que le slug. */
export function alerterOffreSansLieu(offer: Pick<JobOffer, "slug">): void {
  if (!isJsonLdValidateurEnabled()) return;
  console.warn(
    `[jsonld-validateur] offre publiée sans lieu : aucun JobPosting émis (slug=${offer.slug})`,
  );
}

/**
 * Nombre d'offres publiées, non pourvues, ni à distance, sans ville ni lieux multiples : celles qui
 * n'émettent plus de JobPosting. `null` si le drapeau est coupé. Le filtre sur `jobLocations` (JSON)
 * se fait en JS, pas en SQL.
 */
export async function compterOffresSansLieu(
  estMissionFreelance: (offer: OffreLue) => Promise<boolean> = async () => false,
): Promise<number | null> {
  if (!isJsonLdValidateurEnabled()) return null;
  const rows = await prisma.jobOffer.findMany({
    where: {
      status: "published",
      filledAt: null,
      workMode: { not: "remote" },
      OR: [{ city: null }, { city: "" }],
    },
    select: {
      workMode: true,
      city: true,
      jobLocations: true,
      slug: true,
      titleFr: true,
      employmentType: true,
      secondaryEmploymentType: true,
      natureCollaboration: true,
    },
  });
  let n = 0;
  for (const r of rows) {
    if (!offreAUnLieu(r)) {
      n++;
      continue;
    }
    // Peut-être un lieu seulement via `jobLocations` : une mission freelance ne l'utilise pas.
    if (!offreAUnLieu(r, { formateurFreelance: true }) && (await estMissionFreelance(r))) n++;
  }
  console.warn(`[jsonld-validateur] offres publiées sans lieu : ${n}`);
  return n;
}
