/**
 * Espace client : « j'ai perdu mon lien » (ADR 0086, lot L4). S'exécute APRÈS la réponse HTTP : rien de
 * ce qui se passe ici ne peut se lire dans la réponse, ni dans son délai.
 */
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

import { lireEtatEspaceClient } from "../interrupteur";
import { signalerPlafondAtteint } from "./alerte-plafond";
import { SYSTEME, tracerAcces } from "./journal";
import { creerLien, envoyerLien } from "./liens";
import {
  accesOuvert,
  effacementDemande,
  SELECT_MEMBRE,
  verrouillerMembre,
  type MembreComplet,
} from "./membre";
import { FENETRE_LIENS_MS, LIENS_MAX_PAR_MEMBRE_ET_HEURE, plafondLiensParHeure } from "./regles";

type Creation =
  { readonly membre: MembreComplet; readonly jeton: string } | { readonly plafond: number };

/** Les plafonds se comptent EN BASE : ils tiennent même si Redis tombe. */
async function creerSousPlafond(vise: MembreComplet): Promise<Creation | null> {
  return prisma.$transaction(async (tx) => {
    const membre = await verrouillerMembre(tx, vise.clientId, vise.id);
    if (!membre || (await accesOuvert(membre, tx)) === null) return null;
    if (await effacementDemande(tx, [membre.emailHash])) return null;
    // Sans ce verrou, deux demandes simultanées compteraient chacune sans voir l'autre.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('espace_client.liens'))`;
    const maintenant = new Date();
    const depuis = { creeLe: { gt: new Date(maintenant.getTime() - FENETRE_LIENS_MS) } };
    const duMembre = await tx.espaceClientLien.count({ where: { membreId: membre.id, ...depuis } });
    if (duMembre >= LIENS_MAX_PAR_MEMBRE_ET_HEURE) return null;
    const enTout = await tx.espaceClientLien.count({ where: { nature: "redemande", ...depuis } });
    const membresActifs = await tx.espaceClientMembre.count({ where: { retireLe: null } });
    const plafond = plafondLiensParHeure(membresActifs);
    if (enTout >= plafond) return { plafond };
    const jeton = await creerLien(tx, membre.id, "redemande", maintenant);
    // Une adresse inconnue n'arrive jamais ici : elle ne laisse aucune trace.
    const trace = { clientId: membre.clientId, membreId: membre.id };
    await tracerAcces(tx, { ...trace, action: "lien_demande", acteur: { type: "public" } });
    await tracerAcces(tx, { ...trace, action: "lien_envoye", acteur: SYSTEME });
    return { membre, jeton };
  });
}

/** Un lien par entreprise dont cette adresse est membre. Ne lève jamais, ne rend rien. */
export async function traiterDemandeDeLien(email: string): Promise<void> {
  try {
    if ((await lireEtatEspaceClient()) === "eteint") return;
    const empreinte = hashEmailForLookup(email);
    if (empreinte === null) return;
    // L'adresse INVITÉE seulement (ADR 0086) : une autre adresse de la même personne n'ouvre rien. Si la
    // sienne a changé, on l'invite de nouveau.
    const membres = await prisma.espaceClientMembre.findMany({
      where: { emailHash: empreinte, retireLe: null },
      select: {
        ...SELECT_MEMBRE,
        contact: {
          select: {
            ...SELECT_MEMBRE.contact.select,
            adresses: {
              where: { emailHash: empreinte, effaceLe: null },
              select: { email: true, emailHash: true },
            },
          },
        },
      },
    });
    for (const vise of membres) {
      const adresse = vise.contact.adresses[0]?.email;
      if (adresse === undefined) continue;
      const cree = await creerSousPlafond(vise);
      if (cree === null) continue;
      if ("plafond" in cree) await signalerPlafondAtteint(cree.plafond);
      else await envoyerLien({ ...cree, nature: "redemande", adresse });
    }
  } catch (erreur) {
    const nom = erreur instanceof Error ? erreur.name : "erreur inconnue";
    console.error(`[espace-client] demande de lien non traitée : ${nom}`);
  }
}
