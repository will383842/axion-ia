/**
 * Espace client : « j'ai perdu mon lien » (ADR 0086, lot L4). S'exécute APRÈS la réponse HTTP : rien de
 * ce qui se passe ici ne peut se lire dans la réponse, ni dans son délai.
 */
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

import { lireEtatEspaceClient } from "../interrupteur";
import { tracerAcces } from "./journal";
import { creerLien, envoyerLien } from "./liens";
import { accesOuvert, SELECT_MEMBRE, verrouillerFiche, type MembreComplet } from "./membre";
import {
  FENETRE_LIENS_MS,
  LIENS_MAX_PAR_MEMBRE_ET_HEURE,
  LIENS_REDEMANDES_MAX_PAR_HEURE,
} from "./regles";

/** Les plafonds se comptent EN BASE : ils tiennent même si Redis tombe. */
async function creerSousPlafond(
  vise: MembreComplet,
): Promise<{ membre: MembreComplet; jeton: string } | null> {
  return prisma.$transaction(async (tx) => {
    await verrouillerFiche(tx, vise.clientId);
    const membre = await tx.espaceClientMembre.findUnique({
      where: { id: vise.id },
      select: SELECT_MEMBRE,
    });
    if (!membre || (await accesOuvert(membre, tx)) === null) return null;
    // Sans ce verrou, deux demandes simultanées compteraient chacune sans voir l'autre.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('espace_client.liens'))`;
    const maintenant = new Date();
    const depuis = { creeLe: { gt: new Date(maintenant.getTime() - FENETRE_LIENS_MS) } };
    const duMembre = await tx.espaceClientLien.count({ where: { membreId: membre.id, ...depuis } });
    if (duMembre >= LIENS_MAX_PAR_MEMBRE_ET_HEURE) return null;
    const enTout = await tx.espaceClientLien.count({ where: { nature: "redemande", ...depuis } });
    if (enTout >= LIENS_REDEMANDES_MAX_PAR_HEURE) {
      console.error("[espace-client] plafond horaire de liens atteint : aucun lien créé");
      return null;
    }
    const jeton = await creerLien(tx, membre.id, "redemande", maintenant);
    await tracerAcces(tx, {
      action: "lien_demande",
      clientId: membre.clientId,
      membreId: membre.id,
    });
    return { membre, jeton };
  });
}

/** Un lien par entreprise dont cette adresse est membre. Ne lève jamais, ne rend rien. */
export async function traiterDemandeDeLien(email: string): Promise<void> {
  try {
    if ((await lireEtatEspaceClient()) === "eteint") return;
    const empreinte = hashEmailForLookup(email);
    if (empreinte === null) return;
    const adresses = await prisma.clientContactAdresse.findMany({
      where: { emailHash: empreinte, effaceLe: null, contact: { statut: "actif", partiLe: null } },
      select: {
        email: true,
        contact: {
          select: {
            espaceClientMembres: { where: { retireLe: null }, select: SELECT_MEMBRE },
          },
        },
      },
    });
    const vises = adresses.flatMap((a) =>
      a.contact.espaceClientMembres.map((membre) => ({ membre, adresse: a.email })),
    );
    for (const { membre, adresse } of vises) {
      // Deux membres d'une même fiche derrière une adresse (ajoutée après coup) : on ne sait pas qui
      // demande, donc aucun lien.
      if (vises.filter((v) => v.membre.clientId === membre.clientId).length > 1) {
        console.error(`[espace-client] adresse commune à deux membres, membre ${membre.id}`);
        continue;
      }
      const cree = await creerSousPlafond(membre);
      if (cree) await envoyerLien({ ...cree, nature: "redemande", adresse });
    }
  } catch (erreur) {
    const nom = erreur instanceof Error ? erreur.name : "erreur inconnue";
    console.error(`[espace-client] demande de lien non traitée : ${nom}`);
  }
}
