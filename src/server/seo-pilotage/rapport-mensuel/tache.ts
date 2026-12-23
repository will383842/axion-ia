/**
 * Envoi mensuel du rapport (P-mesure-10).
 *
 * ÉTEINT PAR DÉFAUT : sans `SEO_RAPPORT_MENSUEL_ENABLED="true"` exact, ni lecture ni envoi.
 * Le passage est quotidien ; l'envoi part à partir du 1er lundi du mois (heure de Paris).
 *
 * Un seul envoi par mois : la marque est une ligne `ContentGenConfig` dont la clé est unique. Elle est
 * créée AVANT l'envoi (elle survit à un redémarrage du worker comme à une purge de Redis) et retirée
 * si l'envoi échoue. Choix assumé : un arrêt entre la marque et l'envoi fait sauter le mois plutôt
 * que d'envoyer deux fois.
 *
 * Canal : le même e-mail que les alertes du pilotage (destinataire du rapport hebdomadaire), journalisé.
 */
import { EmailLogStatus, type PrismaClient } from "../../../../prisma/generated/client";
import { destinataireRapportHebdo } from "@/lib/destinataires-internes";
import { enJour } from "../ingestion/dates";
import { construireRapportMensuel, type DonneesMensuelles } from "./rendu";

export const CLE_ENVOI_PREFIXE = "seo:rapport-mensuel:";
export const GABARIT_JOURNAL = "seo-rapport-mensuel";

export function rapportMensuelActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_RAPPORT_MENSUEL_ENABLED"] === "true";
}

/** AAAA-MM-JJ à l'heure de Paris. */
export function jourParis(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);
}

export function moisPrecedent(mois: string): string {
  const [a, m] = mois.split("-").map(Number);
  return enJour(new Date(Date.UTC(a!, m! - 2, 1))).slice(0, 7);
}

/** Vrai à partir du 1er lundi du mois (un passage manqué est rattrapé les jours suivants). */
export function envoiDu(maintenant: Date): boolean {
  const [a, m, j] = jourParis(maintenant).split("-").map(Number);
  const premierJour = new Date(Date.UTC(a!, m! - 1, 1)).getUTCDay(); // 0 = dimanche
  const premierLundi = 1 + ((8 - premierJour) % 7);
  return j! >= premierLundi;
}

export interface DepsRapportMensuel {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly envoyer: (m: {
    to: string;
    subject: string;
    html: string;
    text: string;
  }) => Promise<{ messageId: string }>;
  readonly lire?: (mois: string, maintenant: Date) => Promise<DonneesMensuelles>;
  readonly journaliser?: (e: {
    destinataire: string;
    statut: "sent" | "failed";
    messageId?: string;
    erreur?: string;
    jobId: string;
  }) => Promise<void>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: () => Date;
}

export type IssueRapportMensuel =
  { readonly issue: "saute"; readonly motif: string } | { readonly issue: "fait" };

async function journaliserParDefaut(
  e: Parameters<NonNullable<DepsRapportMensuel["journaliser"]>>[0],
): Promise<void> {
  const { cloturerJournal } = await import("@/server/email/email-log");
  await cloturerJournal({
    template: GABARIT_JOURNAL,
    recipient: e.destinataire,
    locale: "fr",
    marketing: false,
    attempts: 1,
    status: e.statut === "sent" ? EmailLogStatus.sent : EmailLogStatus.failed,
    ...(e.messageId ? { providerMessageId: e.messageId } : {}),
    ...(e.erreur ? { error: e.erreur } : {}),
    ...(e.statut === "sent" ? { sentAt: new Date() } : { failedAt: new Date() }),
    jobId: e.jobId,
  });
}

export async function tacheRapportMensuel(deps: DepsRapportMensuel): Promise<IssueRapportMensuel> {
  if (!rapportMensuelActif(deps.env ?? process.env)) {
    return { issue: "saute", motif: "rapport_mensuel_eteint" };
  }
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  if (!envoiDu(maintenant)) return { issue: "saute", motif: "avant_premier_lundi" };
  const mois = moisPrecedent(jourParis(maintenant).slice(0, 7));
  const cle = `${CLE_ENVOI_PREFIXE}${mois}`;
  try {
    await deps.prisma.contentGenConfig.create({
      data: { key: cle, value: { prisLe: maintenant.toISOString() } },
    });
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === "P2002") {
      return { issue: "saute", motif: "deja_envoye" };
    }
    throw err;
  }
  const liberer = () =>
    deps.prisma.contentGenConfig.delete({ where: { key: cle } }).catch(() => undefined);
  const journaliser = deps.journaliser ?? journaliserParDefaut;
  const destinataire = destinataireRapportHebdo();
  const jobId = `${GABARIT_JOURNAL}-${mois}`;
  let messageId: string;
  try {
    const lire =
      deps.lire ??
      (async (m: string, t: Date) =>
        (await import("./lecture")).lireDonneesMensuelles(deps.prisma as never, m, t));
    const courriel = construireRapportMensuel(await lire(mois, maintenant));
    messageId = (await deps.envoyer({ to: destinataire, ...courriel })).messageId;
  } catch (err) {
    await liberer();
    const erreur = (err instanceof Error ? err.message : String(err)).slice(0, 2000);
    await journaliser({ destinataire, statut: "failed", erreur, jobId }).catch(() => undefined);
    throw err;
  }
  // L'e-mail est parti : un journal en panne ne doit jamais retirer la marque.
  await journaliser({ destinataire, statut: "sent", messageId, jobId }).catch(() => undefined);
  return { issue: "fait" };
}
