/**
 * Envoi mensuel du rapport (P-mesure-10).
 *
 * ÉTEINT PAR DÉFAUT : sans `SEO_RAPPORT_MENSUEL_ENABLED="true"` exact, ni lecture ni envoi.
 * Le passage est quotidien ; l'envoi part à partir du 1er lundi du mois (heure de Paris).
 *
 * Un seul envoi par mois : la marque est une ligne `ContentGenConfig` dont la clé est unique. Elle est
 * créée AVANT l'envoi (elle survit à un redémarrage du worker comme à une purge de Redis) et neutralisée
 * (`{ libre: true }`, jamais supprimée)
 * si rien n'est parti (refus du relais, panne avant transmission) ; elle reste si l'issue est inconnue.
 * Choix assumé : un arrêt entre la marque et l'envoi fait sauter le mois plutôt
 * que d'envoyer deux fois.
 *
 * Canal : le même e-mail que les alertes du pilotage (destinataire du rapport hebdomadaire), journalisé.
 */
import { EmailLogStatus, type PrismaClient } from "../../../../prisma/generated/client";
import { destinataireRapportHebdo } from "../adaptateur/axion-lib-destinataires-internes";
import { enJour } from "../ingestion/dates";
import { construireRapportMensuel, type DonneesMensuelles } from "./rendu";

export const CLE_ENVOI_PREFIXE = "seo:rapport-mensuel:";
export const GABARIT_JOURNAL = "seo-rapport-mensuel";
const MARQUE_LIBRE = { libre: true };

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

/** Jusqu'à ce jour du mois (exclu), on attend que Google ait publié le mois entier. */
export const JOUR_ENVOI_SANS_ATTENDRE = 10;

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
  /** Vrai si le relais a PU prendre le message malgré l'erreur. */
  readonly echecAmbigu?: (e: unknown) => Promise<boolean>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: () => Date;
}

export type IssueRapportMensuel =
  { readonly issue: "saute"; readonly motif: string } | { readonly issue: "fait" };

async function journaliserParDefaut(
  e: Parameters<NonNullable<DepsRapportMensuel["journaliser"]>>[0],
): Promise<void> {
  const { cloturerJournal } = await import("../adaptateur/axion-server-email-email-log");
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

/** Même classement que les réponses écrites à la main (`email-worker`). */
async function echecAmbiguParDefaut(e: unknown): Promise<boolean> {
  const { classerEchecEnvoi } = await import("@/server/queue/workers/email-worker");
  return classerEchecEnvoi(e) === "ambigu";
}

export async function tacheRapportMensuel(deps: DepsRapportMensuel): Promise<IssueRapportMensuel> {
  if (!rapportMensuelActif(deps.env ?? process.env)) {
    return { issue: "saute", motif: "rapport_mensuel_eteint" };
  }
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  if (!envoiDu(maintenant)) return { issue: "saute", motif: "avant_premier_lundi" };
  const mois = moisPrecedent(jourParis(maintenant).slice(0, 7));
  const cle = `${CLE_ENVOI_PREFIXE}${mois}`;
  const prise = { prisLe: maintenant.toISOString() };
  try {
    await deps.prisma.contentGenConfig.create({ data: { key: cle, value: prise } });
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code !== "P2002") throw err;
    // Marque neutralisée par un passage sans envoi : reprise atomique (un seul worker l'obtient).
    const { count } = await deps.prisma.contentGenConfig.updateMany({
      where: { key: cle, value: { equals: MARQUE_LIBRE } },
      data: { value: prise },
    });
    if (count !== 1) return { issue: "saute", motif: "deja_envoye" };
  }
  const liberer = () =>
    deps.prisma.contentGenConfig
      .update({ where: { key: cle }, data: { value: MARQUE_LIBRE } })
      .catch(() => undefined);
  const journaliser = deps.journaliser ?? journaliserParDefaut;
  const destinataire = destinataireRapportHebdo();
  const jobId = `${GABARIT_JOURNAL}-${mois}`;
  const echec = async (err: unknown, prefixe = "") => {
    const erreur = `${prefixe}${err instanceof Error ? err.message : String(err)}`.slice(0, 2000);
    await journaliser({ destinataire, statut: "failed", erreur, jobId }).catch(() => undefined);
  };
  let courriel: ReturnType<typeof construireRapportMensuel>;
  try {
    const lire =
      deps.lire ??
      (async (m: string, t: Date) =>
        (await import("./lecture")).lireDonneesMensuelles(deps.prisma as never, m, t));
    const donnees = await lire(mois, maintenant);
    // Un 1er lundi tombant le 1er ou le 2 précède la publication des derniers jours par Google :
    // sans attente, le rapport partirait « mois incomplet », sans aucun chiffre.
    const jour = Number(jourParis(maintenant).slice(8));
    if (donnees.jours.mesures < donnees.jours.attendus && jour < JOUR_ENVOI_SANS_ATTENDRE) {
      await liberer();
      return { issue: "saute", motif: "mois_pas_encore_collecte" };
    }
    courriel = construireRapportMensuel(donnees);
  } catch (err) {
    await liberer();
    await echec(err);
    throw err;
  }
  let messageId: string;
  try {
    messageId = (await deps.envoyer({ to: destinataire, ...courriel })).messageId;
  } catch (err) {
    // Issue inconnue (le relais a pu prendre le message) : la marque reste, jamais deux envois.
    // Classement lui-même en panne : traité comme inconnu.
    const ambigu = await (deps.echecAmbigu ?? echecAmbiguParDefaut)(err).catch(() => true);
    if (!ambigu) await liberer();
    await echec(err, ambigu ? "[issue-inconnue] " : "");
    throw err;
  }
  // L'e-mail est parti : un journal en panne ne doit jamais retirer la marque.
  await journaliser({ destinataire, statut: "sent", messageId, jobId }).catch(() => undefined);
  return { issue: "fait" };
}
