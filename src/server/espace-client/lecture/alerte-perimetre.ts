/**
 * Espace client : une fiche ouverte n'a pas de périmètre lisible (ADR 0086, lot L7). Ses membres sont
 * renvoyés vers la demande de lien ; l'équipe est prévenue dans la console, une fois par fiche.
 *
 * L'alerte porte l'identifiant de la fiche, jamais son nom ni celui d'un membre. Ne lève jamais.
 */
export const CODE_ALERTE_PERIMETRE = "espace_client_perimetre_refuse";

const CAUSES = {
  passage:
    "Le journal d'activité dit que la fiche est celle d'un particulier, alors qu'elle est enregistrée " +
    "comme entreprise. Son espace reste fermé tant que l'écart n'est pas expliqué.",
  passage_absorbee:
    "Une fiche fusionnée dans celle-ci est celle d'un particulier selon le journal d'activité, alors " +
    "qu'elle est enregistrée comme entreprise. Ses pièces ne sont pas montrées dans l'espace.",
  chaine:
    "Trop de fusions en chaîne sous cette fiche : l'espace ne sait plus ce qui lui appartient et reste fermé.",
} as const;

export async function signalerPerimetreRefuse(
  clientId: string,
  cause: keyof typeof CAUSES,
): Promise<void> {
  console.error(`[espace-client] périmètre refusé : ${cause}`);
  try {
    // Import DYNAMIQUE : le service tire `next-auth`.
    const { creerOuDedup } = await import("@/server/qualiopi/alertes/alertes-service");
    await creerOuDedup({
      code: CODE_ALERTE_PERIMETRE,
      niveau: "important",
      titre: "Espace client : une fiche ne peut pas être montrée",
      message: CAUSES[cause],
      cibleType: "Client",
      cibleId: clientId,
      metadata: { cause },
    });
  } catch (erreur) {
    const nom = erreur instanceof Error ? erreur.name : "erreur inconnue";
    console.error(`[espace-client] alerte de périmètre non émise : ${nom}`);
  }
}
