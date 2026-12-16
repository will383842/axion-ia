// Offres publiées sans lieu exploitable : aucun JobPosting n'est émis (P-dc-6), l'alerte et le
// compteur ne servent qu'à le faire savoir. Alerte et compteur sont sous JSONLD_VALIDATEUR_ENABLED
// (lecture brute de process.env, défaut coupé), la suppression du JSON-LD, elle, est inconditionnelle.
import { prisma } from "@/lib/prisma";
import type { JobOffer } from "../../../prisma/generated/client";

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
export async function compterOffresSansLieu(): Promise<number | null> {
  if (!isJsonLdValidateurEnabled()) return null;
  const rows = await prisma.jobOffer.findMany({
    where: {
      status: "published",
      filledAt: null,
      workMode: { not: "remote" },
      OR: [{ city: null }, { city: "" }],
    },
    select: { jobLocations: true },
  });
  const n = rows.filter(
    (r) =>
      !Array.isArray(r.jobLocations) ||
      !(r.jobLocations as Array<{ city?: string }>).some((l) => l?.city),
  ).length;
  console.warn(`[jsonld-validateur] offres publiées sans lieu : ${n}`);
  return n;
}
