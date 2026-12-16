/**
 * « Virement fait » posé depuis la CONSOLE : le suivi Telegram est mis à jour et le message d'annonce
 * édité (« ✅ Payé le JJ/MM (console) »). Best effort : ne lève jamais, ne casse jamais l'action appelante.
 */

import { prisma } from "@/lib/prisma";
import { editerMessage } from "@/server/notifications/channels/telegram-interactif";

import { lireSuivi } from "./jetons";
import { noterPaye } from "./suivi";

export async function signalerPayeDepuisConsole(
  numeros: ReadonlyArray<string>,
  adminId: string | null | undefined,
  now: Date = new Date(),
): Promise<void> {
  // Une seule lecture (lourde) de la source pour tous les numéros, faite à la demande.
  let aVirer: ReadonlyArray<{ numero: string }> | undefined;
  for (const numero of numeros) {
    try {
      // Import dynamique : `facturation` importe ce module ; un import statique ferait un cycle.
      aVirer ??= await (await import("../facturation")).lireVirementsAFaire();
      const nouveau = await noterPaye(numero, {
        via: "console",
        adminId: adminId ?? null,
        now,
        aVirer,
      });
      if (!nouveau) continue; // pas de ligne de suivi, ou déjà noté payé
      const suivi = await lireSuivi(numero);
      if (suivi?.messageId == null) continue;
      let prenom = "";
      if (adminId) {
        const a = await prisma.adminUser.findUnique({
          where: { id: adminId },
          select: { name: true },
        });
        prenom = a?.name.trim().split(/\s+/)[0] ?? "";
      }
      const jour = now.toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        timeZone: "Europe/Paris",
      });
      await editerMessage({
        messageId: suivi.messageId,
        texte: `✅ Payé le ${jour}${prenom ? ` par ${prenom}` : ""} (console)`,
        boutons: [],
      });
    } catch {
      // best effort
    }
  }
}
