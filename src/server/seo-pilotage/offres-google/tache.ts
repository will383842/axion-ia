/**
 * Tâche `offres-google` : retraits quotidiens des offres /carrieres vers l'API Indexing de Google.
 *
 * Une offre dont `validThrough` vient de passer (moins de 48 h) perd son JobPosting : Google doit
 * recevoir URL_DELETED. Sans cette tâche, personne ne lançait `scripts/seo/notifier-offres-google.ts`.
 * La tâche ne fait QUE les retraits (jamais d'URL_UPDATED : ils restent à la main, sous le quota de
 * 200/jour partagé avec les autres envois).
 *
 * ÉTEINTE PAR DÉFAUT : sans `CONTENT_PILOTAGE_SEO="true"` (porte du worker) ET
 * `GOOGLE_INDEXING_API_ENABLED="true"` exact, elle saute AVANT toute lecture de base.
 * Un retrait mis en file est retenu (registre) : la fenêtre de 48 h ne le renvoie pas le lendemain. Des nombres seulement dans les journaux.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import {
  notifierOffresGoogle,
  type RegistreRetraits,
} from "../adaptateur/axion-lib-careers-notifier-offres-google";
import { buildStub, estTableAbsente } from "../interrupteur";

export function offresGoogleActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["GOOGLE_INDEXING_API_ENABLED"] === "true";
}

export interface DepsOffresGoogle {
  readonly prisma: Pick<PrismaClient, "jobOffer">;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly lireQuota: () => Promise<number | null>;
  readonly envoyer: (
    urls: string[],
    entityId: string,
    evenement: "update" | "delete",
  ) => Promise<boolean | void>;
  /** Retraits déjà mis en file : un seul envoi par offre expirée. */
  readonly retraits: RegistreRetraits;
  readonly maintenant?: () => Date;
}

export type IssueOffresGoogle =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly retraits: number; readonly envoyees: number };

export async function tacheOffresGoogle(deps: DepsOffresGoogle): Promise<IssueOffresGoogle> {
  const env = deps.env ?? process.env;
  if (!offresGoogleActif(env)) return { issue: "saute", motif: "eteint" };
  if (buildStub(env)) return { issue: "saute", motif: "stub" };
  const quota = await deps.lireQuota();
  // Compteur illisible : jamais 0 par défaut, on ne risque pas de dépasser le quota.
  if (quota === null) return { issue: "saute", motif: "quota_illisible" };
  try {
    const offres = await deps.prisma.jobOffer.findMany({
      where: { status: "published" },
      select: {
        slug: true,
        status: true,
        filledAt: true,
        indexationTier: true,
        validThrough: true,
      },
    });
    const r = await notifierOffresGoogle({
      offres,
      appliquer: true,
      interrupteurAllume: true,
      retraitsSeulement: true,
      dejaEnvoyees: quota,
      envoyer: deps.envoyer,
      retraits: deps.retraits,
      ...(deps.maintenant ? { now: deps.maintenant() } : {}),
    });
    return { issue: "fait", retraits: r.urlsSupprimees.length, envoyees: r.envoyees };
  } catch (e) {
    if (estTableAbsente(e)) return { issue: "saute", motif: "table_absente" };
    throw e;
  }
}
