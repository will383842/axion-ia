/**
 * Écriture de la page et du canal d'arrivée d'une réservation (C7a). Appelée par l'action de
 * réservation APRÈS le succès chez Calendly, jamais avant, et sans jamais la faire échouer : le
 * rendez-vous est pris, c'est le plus important ; une mesure manquée se tait (table pas encore
 * migrée pendant la fenêtre app/worker, base indisponible).
 *
 * `arrivee` vient du cookie `axion_utm`, posé SEULEMENT après « Accepter » : sans accord, elle
 * vaut `null` et rien n'est écrit (« non attribué »). Éteint par défaut (`PROSPECTS_ARRIVEE_ENABLED`).
 */
import { arriveeActive, type Arrivee } from "@/lib/arrivee";

export interface PrismaArrivee {
  rendezVousArrivee: {
    upsert(args: {
      where: { eventUri: string };
      create: { eventUri: string; pageArrivee: string; canalArrivee: string };
      update: Record<string, never>;
    }): Promise<unknown>;
  };
}

export type IssueArrivee = "enregistree" | "eteint" | "sans_arrivee" | "echec";

export async function enregistrerArrivee(
  entree: { eventUri: string; arrivee: Arrivee | null },
  prisma?: PrismaArrivee,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<IssueArrivee> {
  if (!arriveeActive(env)) return "eteint";
  if (!entree.arrivee || !entree.eventUri) return "sans_arrivee";
  try {
    const client = prisma ?? ((await import("@/lib/prisma")).prisma as unknown as PrismaArrivee);
    const eventUri = entree.eventUri.slice(0, 255);
    await client.rendezVousArrivee.upsert({
      where: { eventUri },
      create: {
        eventUri,
        pageArrivee: entree.arrivee.pa.slice(0, 300),
        canalArrivee: entree.arrivee.ca.slice(0, 20),
      },
      // Premier contact : une ligne existante n'est jamais réécrite.
      update: {},
    });
    return "enregistree";
  } catch {
    return "echec";
  }
}
