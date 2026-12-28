/**
 * Le SEUL écrivain de l'interrupteur de l'espace client (ADR 0086). Appelé par la seule action de la
 * console ; `gardes-de-source.spec.ts` rougit si un autre fichier écrit cette clé.
 *
 * Le réglage et sa ligne `activity_logs` s'écrivent dans la même transaction : sans trace, pas de bascule.
 * Le verrou consultatif range deux bascules simultanées l'une après l'autre : la seconde relit l'état
 * laissé par la première, et son « avant » est juste. Rien n'est gardé en mémoire : l'état écrit vaut dès
 * la lecture suivante. Aucun accès n'est créé ni retiré ici.
 */
import { prisma } from "@/lib/prisma";
import { journaliser, type ClientJournal } from "@/server/journal/journaliser";

import {
  CLE_ESPACE_CLIENT,
  ETATS_ESPACE_CLIENT,
  etatDepuisReglage,
  type EtatEspaceClient,
} from "./interrupteur";

export interface BasculeEspaceClient {
  readonly avant: EtatEspaceClient;
  readonly apres: EtatEspaceClient;
}

type ClientBascule = ClientJournal & {
  $executeRaw: typeof prisma.$executeRaw;
  setting: Pick<typeof prisma.setting, "findUnique" | "upsert">;
};

export async function basculerEspaceClient(
  entree: { readonly etat: EtatEspaceClient; readonly adminUserId: string },
  client: {
    $transaction: <T>(fn: (tx: ClientBascule) => Promise<T>) => Promise<T>;
  } = prisma as never,
): Promise<BasculeEspaceClient> {
  const apres = entree.etat;
  // `actif` est l'état des lots Qualiopi : ici, il serait relu « éteint ».
  if (!ETATS_ESPACE_CLIENT.includes(apres)) {
    throw new TypeError(`Espace client : état invalide « ${String(apres)} ».`);
  }
  return client.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('espace_client.interrupteur'))`;
    const ligne = await tx.setting.findUnique({
      where: { key: CLE_ESPACE_CLIENT },
      select: { value: true },
    });
    const avant = etatDepuisReglage(ligne?.value);
    await tx.setting.upsert({
      where: { key: CLE_ESPACE_CLIENT },
      create: {
        key: CLE_ESPACE_CLIENT,
        value: { etat: apres },
        description: "Espace client des entreprises (eteint / essai / ouvert)",
        updatedBy: entree.adminUserId,
      },
      update: { value: { etat: apres }, updatedBy: entree.adminUserId },
    });
    await journaliser(
      tx,
      {
        action: "espace_client.interrupteur_bascule",
        // Pas de `targetId` : la colonne est un UUID, la clé est du texte.
        targetType: "setting",
        changes: { cle: CLE_ESPACE_CLIENT, avant, apres },
        session: { userId: entree.adminUserId },
      },
      { exiger: true },
    );
    return { avant, apres };
  });
}
