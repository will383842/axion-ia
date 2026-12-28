// Garde-fous contre le double envoi d'une demande de campagne (jeton à usage unique, doublon récent).
import "server-only";
import type { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";

const DUREE_JETON_S = 600;

export const MESSAGE_PANNE_JETON = "Service momentané indisponible, réessayez.";
export const MESSAGE_JETON_DEJA_PRIS =
  "Ce récapitulatif a déjà été envoyé (ou a expiré) : rien n'a été recréé. Vérifiez la liste des campagnes, ou recommencez depuis le formulaire.";
const FENETRE_DOUBLON_MS = 10 * 60_000;

/**
 * Consomme le jeton du récapitulatif (Redis SET NX, 10 min) : un second envoi du même récapitulatif
 * (double clic, rechargement, « Affiner » répété) est refusé. Redis en panne : refus en mode
 * « lancer », le contrôle de doublon en base suffit pour un brouillon.
 */
export async function consommerJeton(
  jeton: string | undefined,
): Promise<"ok" | "absent" | "deja" | "panne"> {
  if (jeton === undefined || !/^[A-Za-z0-9-]{16,64}$/.test(jeton)) return "absent";
  try {
    const r = await redis.set(`f159:jeton:${jeton}`, "1", "EX", DUREE_JETON_S, "NX");
    return r === "OK" ? "ok" : "deja";
  } catch {
    // Redis en panne : un lancement est refusé (jamais deux fois la dépense) ; un brouillon passe.
    return "panne";
  }
}

/** Vrai si une campagne de même nom et même début, brouillon/programmée/en cours, date de moins de 10 min. */
export async function campagneDejaCreee(
  db: Pick<typeof prisma, "coverageCampaign">,
  inputs: ReadonlyArray<{ name: string; startDate?: string | undefined }>,
  maintenant: Date,
): Promise<boolean> {
  const depuis = new Date(maintenant.getTime() - FENETRE_DOUBLON_MS);
  for (const i of inputs) {
    const trouvee = await db.coverageCampaign.findFirst({
      where: {
        name: i.name,
        ...(i.startDate ? { startDate: new Date(i.startDate) } : {}),
        status: { in: ["draft", "scheduled", "running"] },
        createdAt: { gte: depuis },
      },
      select: { id: true },
    });
    if (trouvee) return true;
  }
  return false;
}
