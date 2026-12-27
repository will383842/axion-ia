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
  FENETRE_LIENS_MS,
  LIENS_MAX_PAR_MEMBRE_ET_HEURE,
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

/** Un second clic ne doit pas envoyer un second e-mail. */
const ECART_ENTRE_LIENS_MS = 60_000;

/**
 * Compté par PERSONNE : retirer, réinviter ou changer d'adresse crée un autre membre, et ne remet pas le
 * compteur à zéro. À lire sous le verrou de la fiche.
 */
export async function refusDeLien(
  tx: Tx,
  personne: { readonly clientId: string; readonly contactId: string },
  maintenant: Date,
  ecartExige: boolean,
): Promise<"lien_recent" | "trop_de_liens" | null> {
  const liens = await tx.espaceClientLien.findMany({
    where: { membre: personne, creeLe: { gt: new Date(maintenant.getTime() - FENETRE_LIENS_MS) } },
    select: { creeLe: true, revokedAt: true },
  });
  const recent = (l: (typeof liens)[number]) =>
    l.revokedAt === null && maintenant.getTime() - l.creeLe.getTime() < ECART_ENTRE_LIENS_MS;
  if (ecartExige && liens.some(recent)) return "lien_recent";
  return liens.length >= LIENS_MAX_PAR_MEMBRE_ET_HEURE ? "trop_de_liens" : null;
}

interface Envoi {
  readonly membre: MembreComplet;
  readonly nature: NatureLien;
  readonly jeton: string;
  readonly adresse: string;
}

/** `adresseRetenue` : l'adresse ne reçoit plus nos e-mails (rebond, opposition). Réessayer ne sert à rien. */
export interface Remise {
  readonly emailEnFile: boolean;
  readonly adresseRetenue: boolean;
}

/**
 * Met l'e-mail en file. Ne lève jamais : `false` si rien n'est parti, avec une ligne au journal du
 * serveur (le demandeur, lui, n'en saura rien). L'interrupteur est relu ici, juste avant l'envoi.
 */
export async function envoyerLien(e: Envoi): Promise<boolean> {
  return (await remettre(e)).emailEnFile;
}

/**
 * L'invitation de la console, même pour un second envoi : l'autre gabarit dit « vous avez demandé un
 * lien ». Un lien non remis est ÉTEINT : personne ne l'a reçu, et l'on doit pouvoir recommencer aussitôt.
 */
export async function envoyerOuEteindre(e: Omit<Envoi, "nature">): Promise<Remise> {
  const remise = await remettre({ ...e, nature: "invitation" });
  if (!remise.emailEnFile) {
    await prisma.espaceClientLien.updateMany({
      where: { tokenHash: hacherToken(e.jeton), usedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  return remise;
}

async function remettre(e: Envoi): Promise<Remise> {
  const { membre } = e;
  let adresseRetenue = false;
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
      if (r.enqueued) return { emailEnFile: true, adresseRetenue };
      adresseRetenue = r.retenu !== undefined;
      motif = adresseRetenue ? "adresse retenue" : "file d'e-mails indisponible";
    }
  } catch (erreur) {
    // Le NOM seul : le message d'une erreur de file peut reprendre la charge, donc le lien.
    motif = erreur instanceof Error ? erreur.name : "erreur inconnue";
  }
  console.error(`[espace-client] lien créé mais NON REMIS, membre ${membre.id} : ${motif}`);
  return { emailEnFile: false, adresseRetenue };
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
