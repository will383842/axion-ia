// Notification groupée à Google : URL_UPDATED pour chaque offre /carrieres qui porte un
// JobPosting (publiée, non pourvue, tier 1, non expirée, hors adresse redirigée).
// Logique pure et injectable ; le script `scripts/seo/notifier-offres-google.ts` la branche
// sur Prisma et sur l'API d'indexation. Décision de Will, 09/12/2026 : les viviers restent
// des annonces, il faut donc le dire à Google une fois en ligne.
import { SITE_URL } from "@/lib/seo";
import { isJobOfferIndexable, SLUGS_OFFRES_REDIRIGEES } from "@/lib/careers/job-offers";
import type { JobOffer } from "../../../prisma/generated/client";

/** Quota de l'API Google : 200 par jour, partagé entre URL_DELETED et URL_UPDATED. */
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

/** Fenêtre d'expiration passive : validThrough dépassé depuis moins de 48 h. */
export const FENETRE_EXPIRATION_HEURES = 48;

/**
 * Offres dont la date de validité vient de passer (moins de 48 h) alors qu'elles étaient
 * publiées, non pourvues et indexables : la page n'a plus de JobPosting, Google doit recevoir
 * URL_DELETED. Passé 48 h on ne renvoie plus rien (le passage quotidien a eu sa chance).
 */
export function urlsOffresExpireesDepuis(
  offres: readonly OffreAnnoncee[],
  now = new Date(),
  heures = FENETRE_EXPIRATION_HEURES,
): string[] {
  return offresExpireesDepuis(offres, now, heures)
    .map((e) => e.url)
    .sort();
}

/** Comme `urlsOffresExpireesDepuis`, avec la clé qui identifie CE retrait (adresse et date de fin). */
function offresExpireesDepuis(
  offres: readonly OffreAnnoncee[],
  now: Date,
  heures = FENETRE_EXPIRATION_HEURES,
): { url: string; slug: string; cle: string }[] {
  const debut = now.getTime() - heures * 3_600_000;
  return offres
    .filter((o) => {
      if (o.status !== "published" || o.filledAt) return false;
      if (o.indexationTier !== "tier_1_indexable") return false;
      if (SLUGS_OFFRES_REDIRIGEES.includes(o.slug)) return false;
      const fin = o.validThrough?.getTime();
      return fin !== undefined && fin < now.getTime() && fin >= debut;
    })
    .map((o) => ({
      url: `${SITE_URL}/fr/carrieres/${o.slug}`,
      slug: o.slug,
      cle: `${o.slug}:${o.validThrough?.toISOString()}`,
    }))
    .sort((a, b) => a.url.localeCompare(b.url));
}

/** Retraits déjà partis : la fenêtre de 48 h couvre DEUX passages quotidiens. */
export interface RegistreRetraits {
  readonly deja: (cle: string) => Promise<boolean>;
  readonly poser: (cle: string) => Promise<void>;
}

export interface RapportNotification {
  readonly urls: readonly string[];
  /** URL_DELETED (offres expirées depuis moins de 48 h), envoyées avant les URL_UPDATED. */
  readonly urlsSupprimees: readonly string[];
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
  readonly envoyer: (
    urls: string[],
    entityId: string,
    evenement: "update" | "delete",
  ) => Promise<boolean | void>;
  /** Fourni par la tâche quotidienne : un retrait mis en file n'est plus renvoyé. */
  readonly retraits?: RegistreRetraits;
  /** Notifications déjà parties aujourd'hui (compteur Redis) : le quota de 200/jour est partagé. */
  readonly dejaEnvoyees?: number;
  /** Tâche quotidienne du worker : retraits seulement, aucune URL_UPDATED. */
  readonly retraitsSeulement?: boolean;
  readonly now?: Date;
}): Promise<RapportNotification> {
  const now = opts.now ?? new Date();
  const place = Math.max(0, QUOTA_JOURNALIER - (opts.dejaEnvoyees ?? 0));
  // URL_DELETED d'abord : un retrait vaut plus qu'un rafraîchissement ; un seul quota pour les deux.
  const expirees: { url: string; slug: string; cle: string }[] = [];
  for (const e of offresExpireesDepuis(opts.offres, now)) {
    if (!(await opts.retraits?.deja(e.cle))) expirees.push(e);
  }
  const retraits = expirees.slice(0, place);
  const urlsSupprimees = retraits.map((e) => e.url);
  const urls = opts.retraitsSeulement
    ? []
    : urlsOffresAnnoncees(opts.offres, now).slice(0, place - urlsSupprimees.length);
  if (!opts.appliquer) {
    return { urls, urlsSupprimees, envoyees: 0, appliquer: false, raison: "essai-a-blanc" };
  }
  if (!opts.interrupteurAllume) {
    return { urls, urlsSupprimees, envoyees: 0, appliquer: true, raison: "interrupteur-eteint" };
  }
  const jour = now.toISOString().slice(0, 10);
  let supprimees = 0;
  if (opts.retraits) {
    // Une adresse à la fois : seul un retrait réellement mis en file est retenu comme parti.
    for (const e of retraits) {
      const entite = `joboffer-notif-supprime-${jour}-${e.slug}`;
      if ((await opts.envoyer([e.url], entite, "delete")) === false) continue;
      await opts.retraits.poser(e.cle);
      supprimees += 1;
    }
  } else if (urlsSupprimees.length > 0) {
    await opts.envoyer(urlsSupprimees, `joboffer-notif-supprime-${jour}`, "delete");
    supprimees = urlsSupprimees.length;
  }
  if (urls.length > 0) await opts.envoyer(urls, `joboffer-notif-${jour}`, "update");
  return { urls, urlsSupprimees, envoyees: urls.length + supprimees, appliquer: true };
}
