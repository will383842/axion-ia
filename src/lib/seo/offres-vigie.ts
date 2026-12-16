// Vigie des offres d'emploi (P-dc-6, b et c). Lecture seule : aucune dépublication, aucune
// écriture en base. Les deux contrôles ne parlent que sous JSONLD_VALIDATEUR_ENABLED (défaut
// coupé) ; alertes = console.warn, comme `offres-sans-lieu.ts`. Ne journalise que des slugs.
import { prisma } from "@/lib/prisma";
import { estOffreVivier } from "@/lib/careers/offre-ouverte";
import { SLUGS_OFFRES_REDIRIGEES } from "@/lib/careers/job-offers";
import { buildJobPostingJsonLd } from "@/lib/seo/job-posting";
import { isJsonLdValidateurEnabled } from "@/lib/seo/offres-sans-lieu";
import type { JobOffer } from "../../../prisma/generated/client";

export const JOURS_SANS_MISE_A_JOUR = 30;
const MS_JOUR = 24 * 3600 * 1000;

type OffreVivierLue = Pick<JobOffer, "slug" | "validThrough" | "updatedAt">;

/** Pur : offres vivier sans `validThrough`, non mises à jour depuis 30 jours (ou plus). */
export function offresVivierPerimees(
  offres: ReadonlyArray<OffreVivierLue>,
  maintenant: Date,
  estVivier: (slug: string) => boolean = estOffreVivier,
): string[] {
  const limite = maintenant.getTime() - JOURS_SANS_MISE_A_JOUR * MS_JOUR;
  return offres
    .filter((o) => estVivier(o.slug) && !o.validThrough && o.updatedAt.getTime() <= limite)
    .map((o) => o.slug)
    .sort();
}

/**
 * Tâche mensuelle : alerte console sur les offres vivier publiées, sans date de fin, non mises à
 * jour depuis 30 jours. Aucune action sur les offres. `null` si le drapeau est coupé.
 */
export async function controlerOffresVivierPerimees(
  maintenant: Date = new Date(),
): Promise<string[] | null> {
  if (!isJsonLdValidateurEnabled()) return null;
  const rows = await prisma.jobOffer.findMany({
    where: { status: "published", filledAt: null, validThrough: null },
    select: { slug: true, validThrough: true, updatedAt: true },
  });
  const slugs = offresVivierPerimees(rows, maintenant);
  if (slugs.length > 0) {
    console.warn(
      `[jsonld-validateur] offres vivier sans validThrough, non mises à jour depuis ${JOURS_SANS_MISE_A_JOUR} jours : ${slugs.length} (${slugs.join(", ")}) — à vérifier à la main, aucune dépublication`,
    );
  }
  return slugs;
}

export type BilanPlanJobPosting = {
  readonly urlsPlan: number;
  readonly jobPostingsEmis: number;
  readonly sansJobPosting: string[];
};

/**
 * Pur : URL d'offres au plan carrières (même règle que `sitemap-carrieres.xml`) contre JobPosting
 * réellement émis par `buildJobPostingJsonLd`. `estFreelance` : la lecture Qualiopi, injectée.
 */
export function bilanPlanContreJobPosting(
  offres: ReadonlyArray<JobOffer>,
  maintenant: Date,
  estFreelance: (o: JobOffer) => boolean = () => false,
): BilanPlanJobPosting {
  const auPlan = offres.filter(
    (o) =>
      o.status === "published" &&
      !o.filledAt &&
      o.indexationTier === "tier_1_indexable" &&
      !SLUGS_OFFRES_REDIRIGEES.includes(o.slug) &&
      (!o.validThrough || o.validThrough.getTime() >= maintenant.getTime()),
  );
  const sansJobPosting = auPlan
    .filter((o) => buildJobPostingJsonLd(o, "fr", { formateurFreelance: estFreelance(o) }) === null)
    .map((o) => o.slug)
    .sort();
  return {
    urlsPlan: auPlan.length,
    jobPostingsEmis: auPlan.length - sansJobPosting.length,
    sansJobPosting,
  };
}

/** Mémoire du dernier nombre émis (Redis en production), injectée pour les tests. */
export type MemoireEmis = {
  lire(): Promise<number | null>;
  ecrire(n: number): Promise<void>;
};

const CLE_EMIS = "seo:offres:jobposting-emis";

async function memoireRedis(): Promise<MemoireEmis> {
  const { redis } = await import("@/lib/redis");
  return {
    lire: async () => {
      const v = await redis.get(CLE_EMIS);
      return v === null ? null : Number(v);
    },
    ecrire: async (n) => {
      await redis.set(CLE_EMIS, String(n));
    },
  };
}

/**
 * Compteur console : URL du plan contre JobPosting émis, alerte dès la PREMIÈRE baisse du nombre
 * de JobPosting émis depuis le passage précédent. `null` si le drapeau est coupé.
 */
export async function compterPlanContreJobPosting(
  options: {
    readonly maintenant?: Date;
    readonly estFreelance?: (o: JobOffer) => boolean;
    readonly memoire?: MemoireEmis;
  } = {},
): Promise<BilanPlanJobPosting | null> {
  if (!isJsonLdValidateurEnabled()) return null;
  const offres = await prisma.jobOffer.findMany({
    where: { status: "published", filledAt: null },
  });
  const bilan = bilanPlanContreJobPosting(
    offres,
    options.maintenant ?? new Date(),
    options.estFreelance,
  );
  console.warn(
    `[jsonld-validateur] plan carrières : ${bilan.urlsPlan} URL, ${bilan.jobPostingsEmis} JobPosting émis`,
  );
  const memoire = options.memoire ?? (await memoireRedis());
  const avant = await memoire.lire();
  if (avant !== null && bilan.jobPostingsEmis < avant) {
    console.warn(
      `[jsonld-validateur] ALERTE : JobPosting émis en baisse (${avant} → ${bilan.jobPostingsEmis}) ; offres au plan sans JobPosting : ${bilan.sansJobPosting.join(", ") || "aucune"}`,
    );
  }
  await memoire.ecrire(bilan.jobPostingsEmis);
  return bilan;
}
