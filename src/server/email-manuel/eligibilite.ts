/**
 * Peut-on écrire à la main à cette adresse ? Lu à l'ouverture, à l'aperçu, à l'envoi et au rejeu.
 * Le worker relit tout au départ : ceci ne dispense de rien.
 *
 * Refus : adresse effacée ; opposition ou demande d'effacement sur UNE des adresses connues de la
 * personne ; adresse en rebond définitif ; apporteur opposé à l'animation du réseau ou en opposition
 * sans retour ; fiche d'essai dont l'adresse n'est pas dans la liste blanche ; personne qui doit
 * d'abord être informée de l'origine de ses coordonnées (art. 14), tant que le bloc d'information du
 * premier contact n'existe pas.
 * Toute lecture impossible = refus.
 */

import { MESSAGE_PERSONNE_OPPOSEE } from "@/lib/email-manuel/composeur";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import { oppositionSansRetourActive } from "@/features/apporteurs-reseau/changement-email-blocages";
import { lireRebondDur, verdictAvantEnvoi } from "@/server/email/verdict-envoi";
import { destinatairesAutorises, lireAdressesDEssai } from "@/server/qualiopi/essai/liste-blanche";

import type { ChoixDestinataire } from "./destinataires";
import { ficheDEssai } from "@/server/qualiopi/essai/fiche-d-essai";

export const BLOCAGES = {
  effacee: "Cette adresse a été effacée : on ne peut plus lui écrire.",
  effacement: "Cette personne a demandé l'effacement de ses données : on ne lui écrit plus.",
  oppose: MESSAGE_PERSONNE_OPPOSEE,
  rebond: "Cette adresse est en rebond définitif : les messages n'arrivent pas.",
  essai: "Fiche d'essai : cette adresse n'est pas dans la liste des adresses d'essai.",
  information:
    "Cette personne doit d'abord être informée de l'origine de ses coordonnées. L'envoi depuis la console n'est pas encore possible.",
  verification: "Impossible de vérifier que l'on peut écrire à cette personne : rien n'est envoyé.",
} as const;

export interface EntreeEligibilite {
  readonly choix: Pick<
    ChoixDestinataire,
    "adresse" | "empreinte" | "empreintesDeLaPersonne" | "origineInformation"
  >;
  readonly clientId: string | null;
  /** La fiche d'où l'on écrit : son drapeau d'essai est relu. */
  readonly entiteType: string;
  readonly entiteId: string;
}

async function blocage(e: EntreeEligibilite): Promise<string | null> {
  const { adresse, empreinte, empreintesDeLaPersonne } = e.choix;
  const basse = normalizeEmail(adresse);
  if (
    basse.startsWith("erased:") ||
    basse.endsWith("@anonymise.invalid") ||
    hashEmailForLookup(adresse) !== empreinte
  ) {
    return BLOCAGES.effacee;
  }
  const empreintes = [...new Set([empreinte, ...empreintesDeLaPersonne])];
  const oppositions = await prisma.emailOpposition.findMany({
    where: { emailHash: { in: empreintes } },
    select: { effacementDemandeLe: true },
  });
  if (oppositions.some((o) => o.effacementDemandeLe !== null)) return BLOCAGES.effacement;
  if (oppositions.length > 0) return BLOCAGES.oppose;
  if ((await lireRebondDur(adresse)) !== null) return BLOCAGES.rebond;
  const verdict = await verdictAvantEnvoi(adresse, {
    template: "email-manuel",
    marketing: false,
    sollicitation: true,
    auDepart: true,
  });
  if (verdict.retenu) {
    if (verdict.motif === "rebond_dur") return BLOCAGES.rebond;
    return verdict.motif === "ecarte_effacement" ? BLOCAGES.effacement : BLOCAGES.oppose;
  }

  // Apporteur : par son adresse actuelle ou une adresse qu'il a quittée (changement confirmé).
  const [actuels, quittees] = await Promise.all([
    prisma.apporteurReseau.findMany({
      where: { emailHash: { in: empreintes } },
      select: { id: true },
    }),
    prisma.apporteurChangementEmail.findMany({
      where: { ancienEmailHash: { in: empreintes }, statut: "confirmee" },
      select: { apporteurId: true },
    }),
  ]);
  const apporteurs = [
    ...new Set([...actuels.map((a) => a.id), ...quittees.map((q) => q.apporteurId)]),
  ];
  if (apporteurs.length > 0) {
    const reseau = await prisma.apporteurReseauOpposition.findFirst({
      where: { apporteurId: { in: apporteurs } },
      select: { opposeeLe: true },
    });
    if (reseau !== null) return BLOCAGES.oppose;
    for (const id of apporteurs) {
      if (await oppositionSansRetourActive(id)) return BLOCAGES.oppose;
    }
  }

  // Fiche d'essai : seule la liste blanche reçoit.
  if ((await ficheDEssai(e)) && !destinatairesAutorises([adresse], await lireAdressesDEssai())) {
    return BLOCAGES.essai;
  }
  // En dernier : une opposition ou un effacement l'emportent.
  if (e.choix.origineInformation !== null) return BLOCAGES.information;
  return null;
}

/** `null` = on peut écrire ; sinon la phrase à montrer. Ne lève jamais. */
export async function blocageEnvoi(e: EntreeEligibilite): Promise<string | null> {
  try {
    return await blocage(e);
  } catch (err) {
    console.error(
      "[email-manuel] vérification du destinataire impossible :",
      err instanceof Error ? err.name : "erreur",
    );
    return BLOCAGES.verification;
  }
}
