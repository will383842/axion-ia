/**
 * Server Action de la carte « Espace client » (écran Interrupteurs, ADR 0086) : éteint, essai ou ouvert.
 * Le droit et la confirmation de « ouvert » sont vérifiés ICI, pas seulement à l'écran. L'écriture et sa
 * trace sont dans `basculerEspaceClient`.
 */

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { adminPath } from "@/lib/admin-path";
import { requireAdminWrite } from "@/server/actions/qualiopi/_guards";
import { MOTIF_REFUS, peutEngager } from "@/server/auth/habilitations";
import { basculerEspaceClient } from "@/server/espace-client/bascule";
import { ETATS_ESPACE_CLIENT, type EtatEspaceClient } from "@/server/espace-client/interrupteur";

export type RetourBasculeEspaceClient =
  { ok: true; message: string; etat: EtatEspaceClient } | { ok: false; error: string };

const schema = z.object({
  etat: z.enum(ETATS_ESPACE_CLIENT),
  confirmerOuverture: z.boolean().optional(),
});

const FAIT: Readonly<Record<EtatEspaceClient, string>> = {
  eteint: "Enregistré : l'espace client est éteint, plus personne n'entre.",
  essai: "Enregistré : l'espace client est en essai, pour les fiches de test internes seulement.",
  ouvert: "Enregistré : l'espace client est ouvert aux personnes invitées.",
};

export async function basculerEspaceClientAction(input: {
  etat: string;
  confirmerOuverture?: boolean;
}): Promise<RetourBasculeEspaceClient> {
  const session = await requireAdminWrite();
  // `requireAdminWrite` laisse passer des rôles qui n'ont pas à ouvrir l'espace : direction seule.
  if (!peutEngager(session.role, "piloter_interrupteurs")) {
    return { ok: false, error: MOTIF_REFUS.piloter_interrupteurs };
  }
  const lu = schema.safeParse(input);
  if (!lu.success) {
    return { ok: false, error: "Choix inconnu : éteint, essai ou ouvert. Rechargez la page." };
  }
  const { etat, confirmerOuverture } = lu.data;
  if (etat === "ouvert" && confirmerOuverture !== true) {
    return { ok: false, error: "Pour ouvrir l'espace client, il faut d'abord confirmer." };
  }
  try {
    const { avant, apres } = await basculerEspaceClient({ etat, adminUserId: session.userId });
    revalidatePath(adminPath("fr", "qualiopi/interrupteurs"));
    return { ok: true, etat: apres, message: avant === apres ? "Aucun changement." : FAIT[apres] };
  } catch {
    return { ok: false, error: "Le changement a échoué : rien n'a été modifié. Réessayez." };
  }
}
