/**
 * Espace client : le plafond horaire de liens redemandés est atteint (ADR 0086, lot L4). Des membres
 * attendent un lien qui ne partira pas : l'équipe est prévenue dans la console, au plus une fois par heure.
 *
 * L'alerte ne nomme ni adresse, ni personne, ni entreprise. Ne lève jamais.
 */
import { prisma } from "@/lib/prisma";

import { FENETRE_LIENS_MS } from "./regles";

export const CODE_ALERTE_PLAFOND_LIENS = "espace_client_plafond_liens";

export async function signalerPlafondAtteint(plafond: number): Promise<void> {
  console.error("[espace-client] plafond horaire de liens atteint : aucun lien créé");
  try {
    const maintenant = new Date();
    // `creerOuDedup` tait déjà une alerte OUVERTE ; ceci tait celle qu'on vient de clore.
    const recente = await prisma.alerteSysteme.findFirst({
      where: {
        code: CODE_ALERTE_PLAFOND_LIENS,
        createdAt: { gt: new Date(maintenant.getTime() - FENETRE_LIENS_MS) },
      },
      select: { id: true },
    });
    if (recente) return;
    const quand = maintenant.toLocaleString("fr-FR", {
      timeZone: "Europe/Paris",
      dateStyle: "short",
      timeStyle: "short",
    });
    // Import DYNAMIQUE : le service tire `next-auth`.
    const { creerOuDedup } = await import("@/server/qualiopi/alertes/alertes-service");
    await creerOuDedup({
      code: CODE_ALERTE_PLAFOND_LIENS,
      niveau: "important",
      titre: "Espace client : trop de liens demandés en une heure",
      message:
        `Le ${quand}, ${plafond} liens d'accès ont déjà été demandés en une heure : les demandes suivantes ` +
        "ne reçoivent rien. Soit beaucoup de clients se connectent en même temps, soit quelqu'un abuse du " +
        "formulaire. Les demandes repartent seules dans l'heure ; un client pressé peut être rappelé.",
      metadata: { plafond },
    });
  } catch (erreur) {
    const nom = erreur instanceof Error ? erreur.name : "erreur inconnue";
    console.error(`[espace-client] alerte de plafond non émise : ${nom}`);
  }
}
