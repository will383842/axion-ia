/**
 * Espace client : les liens d'entrée (ADR 0086, lot L4). Le jeton en clair n'existe que dans l'adresse
 * envoyée ; la base n'en garde que l'empreinte. Rien ici ne journalise un jeton ni une adresse.
 */
import { prisma } from "@/lib/prisma";
import {
  NOM_ESPACE_CLIENT_INVITATION,
  NOM_ESPACE_CLIENT_LIEN,
} from "@/lib/email/templates/espace-client-noms";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { SITE_URL } from "@/lib/site-url";
import { hacherToken } from "@/server/qualiopi/tokens/hacher-token";
import { OPTIONS_TACHE_LIEN_ESPACE_CLIENT } from "@/server/queue/options-lien-espace-client";
import { enqueueEmail } from "@/server/queue/queues";

import { CHEMIN_ACCES } from "../routes";
import { accesOuvert, nomAffiche, SELECT_MEMBRE, type MembreComplet, type Tx } from "./membre";
import {
  aFormeDeJeton,
  DUREE_LIEN_MS,
  lienUtilisable,
  nouveauJeton,
  type NatureLien,
} from "./regles";

/** Crée le lien et rend son jeton en clair, une seule fois. */
export async function creerLien(
  tx: Tx,
  membreId: string,
  nature: NatureLien,
  maintenant = new Date(),
): Promise<string> {
  const jeton = nouveauJeton();
  await tx.espaceClientLien.create({
    data: {
      membreId,
      tokenHash: hacherToken(jeton),
      nature,
      creeLe: maintenant,
      expiresAt: new Date(maintenant.getTime() + DUREE_LIEN_MS[nature]),
    },
  });
  return jeton;
}

/**
 * Met l'e-mail en file. Ne lève jamais : `false` si rien n'est parti, avec une ligne au journal du
 * serveur (le demandeur, lui, n'en saura rien). L'interrupteur est relu ici, juste avant l'envoi.
 */
export async function envoyerLien(e: {
  readonly membre: MembreComplet;
  readonly nature: NatureLien;
  readonly jeton: string;
  readonly adresse: string;
}): Promise<boolean> {
  const { membre } = e;
  let motif = "accès fermé";
  try {
    // Un lien ne part que vers l'adresse INVITÉE (ADR 0086).
    if (hashEmailForLookup(e.adresse) !== membre.emailHash) motif = "adresse autre que l'invitée";
    else if ((await accesOuvert(membre)) !== null) {
      const r = await enqueueEmail(
        e.nature === "invitation" ? NOM_ESPACE_CLIENT_INVITATION : NOM_ESPACE_CLIENT_LIEN,
        e.adresse,
        "fr",
        {
          prenom: membre.contact.prenom ?? undefined,
          entreprise: membre.client.raisonSociale,
          lienEspaceClient: `${SITE_URL}${CHEMIN_ACCES}/${e.jeton}`,
        },
        {
          entityType: "EspaceClientMembre",
          entityId: membre.id,
          clientId: membre.clientId,
          ...OPTIONS_TACHE_LIEN_ESPACE_CLIENT,
        },
      );
      if (r.enqueued) return true;
      motif = r.retenu ? "adresse retenue" : "file d'e-mails indisponible";
    }
  } catch (erreur) {
    // Le NOM seul : le message d'une erreur de file peut reprendre la charge, donc le lien.
    motif = erreur instanceof Error ? erreur.name : "erreur inconnue";
  }
  console.error(`[espace-client] lien créé mais NON REMIS, membre ${membre.id} : ${motif}`);
  return false;
}

export interface LienVerifie {
  readonly personne: string;
  readonly entreprise: string;
}

/**
 * Le lien est-il utilisable ? NE LE CONSOMME PAS : les messageries ouvrent les liens. Inconnu, expiré,
 * révoqué, déjà servi, accès fermé : `null` dans tous les cas, sans dire lequel.
 */
export async function verifierLien(jeton: unknown): Promise<LienVerifie | null> {
  if (!aFormeDeJeton(jeton)) return null;
  const lien = await prisma.espaceClientLien.findUnique({
    where: { tokenHash: hacherToken(jeton) },
    select: { expiresAt: true, revokedAt: true, usedAt: true, membre: { select: SELECT_MEMBRE } },
  });
  if (!lien || !lienUtilisable(lien, new Date())) return null;
  if ((await accesOuvert(lien.membre)) === null) return null;
  return {
    personne: nomAffiche(lien.membre.contact),
    entreprise: lien.membre.client.raisonSociale,
  };
}
