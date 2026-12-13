// Notification groupée à Google : URL_UPDATED pour chaque offre /carrieres qui porte un
// JobPosting (publiée, non pourvue, tier 1, non expirée, hors adresse redirigée).
// Logique pure et injectable ; le script `scripts/seo/notifier-offres-google.ts` la branche
// sur Prisma et sur l'API d'indexation. Décision de Will, 09/12/2026 : les viviers restent
// des annonces, il faut donc le dire à Google une fois en ligne.
import { SITE_URL } from "@/lib/seo";
import { isJobOfferIndexable, SLUGS_OFFRES_REDIRIGEES } from "@/lib/careers/job-offers";
import type { JobOffer } from "../../../prisma/generated/client";

/** Quota prudent par passage (le quota de l'API Google est de 200 par jour). */
export const QUOTA_JOURNALIER = 200;

export type OffreAnnoncee = Pick<
  JobOffer,
  "slug" | "status" | "filledAt" | "indexationTier" | "validThrough"
>;

export function urlsOffresAnnoncees(offres: readonly OffreAnnoncee[], now = new Date()): string[] {
  return offres
    .filter((o) => isJobOfferIndexable(o, now) && !SLUGS_OFFRES_REDIRIGEES.includes(o.slug))
    .map((o) => `${SITE_URL}/fr/carrieres/${o.slug}`)
    .sort();
}

export interface RapportNotification {
  readonly urls: readonly string[];
  readonly envoyees: number;
  readonly appliquer: boolean;
  readonly raison?: "interrupteur-eteint" | "essai-a-blanc";
}

/**
 * Essai à blanc par défaut : liste les adresses, n'appelle rien. Avec `appliquer`, envoie
 * URL_UPDATED (au plus QUOTA_JOURNALIER) seulement si `GOOGLE_INDEXING_API_ENABLED=true`.
 * Idempotent : l'identifiant de tâche de la file est déterministe par adresse et par jour,
 * relancer le même jour ne double rien.
 */
export async function notifierOffresGoogle(opts: {
  readonly offres: readonly OffreAnnoncee[];
  readonly appliquer: boolean;
  readonly interrupteurAllume: boolean;
  readonly envoyer: (urls: string[], entityId: string) => Promise<void>;
  readonly now?: Date;
}): Promise<RapportNotification> {
  const now = opts.now ?? new Date();
  const urls = urlsOffresAnnoncees(opts.offres, now).slice(0, QUOTA_JOURNALIER);
  if (!opts.appliquer) return { urls, envoyees: 0, appliquer: false, raison: "essai-a-blanc" };
  if (!opts.interrupteurAllume) {
    return { urls, envoyees: 0, appliquer: true, raison: "interrupteur-eteint" };
  }
  if (urls.length > 0) {
    await opts.envoyer(urls, `joboffer-notif-${now.toISOString().slice(0, 10)}`);
  }
  return { urls, envoyees: urls.length, appliquer: true };
}
