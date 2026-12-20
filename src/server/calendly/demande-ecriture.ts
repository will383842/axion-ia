/**
 * Écriture de ce que le visiteur a saisi en plus du strict nécessaire : son entreprise, « un mot » sur sa
 * demande, la porte par laquelle il est venu (contrat du formulaire du 16/12/2026).
 *
 * Appelée par l'action de réservation APRÈS le succès chez Calendly, jamais avant, et sans jamais la faire
 * échouer : le rendez-vous est pris, c'est le plus important ; une écriture manquée se tait (table pas encore
 * migrée pendant la fenêtre app/worker, base indisponible).
 *
 * 🔑 L'entreprise et le mot sont CHIFFRÉS (`encryptPii`, comme les paroles d'une personne ailleurs dans le
 * dépôt). La porte est une liste fermée, sans donnée sur la personne : en clair.
 * Rien n'est écrit quand les trois champs sont absents (ancien formulaire).
 */
import { encryptPii } from "@/lib/pii-crypto";

export interface PrismaDemande {
  rendezVousDemande: {
    upsert(args: {
      where: { eventUri: string };
      create: {
        eventUri: string;
        entrepriseChiffree: string | null;
        unMotChiffre: string | null;
        porte: string | null;
      };
      update: Record<string, never>;
    }): Promise<unknown>;
  };
}

export type IssueDemande = "enregistree" | "sans_champ" | "echec";

export async function enregistrerDemande(
  entree: {
    eventUri: string;
    entreprise?: string | undefined;
    unMot?: string | undefined;
    porte?: string | undefined;
  },
  prisma?: PrismaDemande,
): Promise<IssueDemande> {
  const { entreprise, unMot, porte } = entree;
  if (!entree.eventUri || (!entreprise && !unMot && !porte)) return "sans_champ";
  try {
    const client = prisma ?? ((await import("@/lib/prisma")).prisma as unknown as PrismaDemande);
    const eventUri = entree.eventUri.slice(0, 255);
    await client.rendezVousDemande.upsert({
      where: { eventUri },
      create: {
        eventUri,
        entrepriseChiffree: entreprise ? encryptPii(entreprise.slice(0, 120)) : null,
        unMotChiffre: unMot ? encryptPii(unMot.slice(0, 500)) : null,
        porte: porte ? porte.slice(0, 24) : null,
      },
      // Premier enregistrement : une ligne existante n'est jamais réécrite.
      update: {},
    });
    return "enregistree";
  } catch {
    return "echec";
  }
}
