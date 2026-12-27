/**
 * Peut-on écrire à la main à cette adresse ? Lu à l'ouverture, à l'aperçu, à l'envoi et au rejeu.
 * Le worker relit tout au départ : ceci ne dispense de rien.
 *
 * Refus : adresse effacée ; opposition ou demande d'effacement sur UNE des adresses connues de la
 * personne, anciennes comprises (`personne.ts`), ou liste de ces adresses impossible à compléter ;
 * demande de suppression d'un stagiaire ; fiche liée vidée par un effacement ;
 * adresse en rebond définitif ; apporteur opposé à l'animation du réseau ou en opposition sans retour ; fiche d'essai dont l'adresse n'est pas dans la liste blanche ; personne qui doit
 * d'abord être informée de l'origine de ses coordonnées (art. 14), quand le rendu figé ne porte pas
 * le bloc d'information du premier contact (avant l'aperçu, rien ne part : on laisse écrire).
 * Toute lecture impossible = refus.
 */

import { MESSAGE_PERSONNE_OPPOSEE } from "@/lib/email-manuel/composeur";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup, normalizeEmail } from "@/lib/security/email-hash";
import { oppositionSansRetourActive } from "@/features/apporteurs-reseau/changement-email-blocages";
import { lireRebondDur, verdictAvantEnvoi } from "@/server/email/verdict-envoi";
import { destinatairesAutorises, lireAdressesDEssai } from "@/server/qualiopi/essai/liste-blanche";

import { chercher, surPlusieursFiches } from "./connues";
import type { ChoixDestinataire } from "./destinataires";
import { ficheDEssai } from "@/server/qualiopi/essai/fiche-d-essai";
import { blocInformationPresent, informationDue } from "./information";
import { suivrePersonne } from "./personne";
import { suppressionDemandee } from "./suppression-stagiaire";
import { lireTrace } from "./trace-effacement";

export const BLOCAGES = {
  effacee: "Cette adresse a été effacée : on ne peut plus lui écrire.",
  effacement: "Cette personne a demandé l'effacement de ses données : on ne lui écrit plus.",
  oppose: MESSAGE_PERSONNE_OPPOSEE,
  rebond: "Cette adresse est en rebond définitif : les messages n'arrivent pas.",
  essai: "Fiche d'essai : cette adresse n'est pas dans la liste des adresses d'essai.",
  information:
    "Cette personne doit d'abord être informée de l'origine de ses coordonnées, et le message ne le fait pas. Refaites l'aperçu.",
  origineInconnue:
    "L'origine de cette adresse n'a pas été enregistrée : reprenez « Écrire à une nouvelle adresse » (si elle n'est pas dans les contacts de la fiche client, ajoutez-la d'abord).",
  plusieursFiches:
    "Cette personne figure sur plusieurs fiches : l'envoi manuel n'est pas possible pour elle pour le moment.",
  personneEffacee:
    "Les informations sur cette personne ont été effacées : on ne peut plus lui écrire.",
  verification: "Impossible de vérifier que l'on peut écrire à cette personne : rien n'est envoyé.",
} as const;

export interface EntreeEligibilite {
  readonly choix: Pick<
    ChoixDestinataire,
    "adresse" | "empreinte" | "empreintesDeLaPersonne" | "origineInformation" | "contactId"
  >;
  readonly clientId: string | null;
  /** La fiche d'où l'on écrit : son drapeau d'essai est relu. */
  readonly entiteType: string;
  readonly entiteId: string;
  /**
   * Le rendu figé qui partira, ou `"avant_apercu"` (ouverture, choix du destinataire : rien ne part).
   * Absent : traité comme un rendu sans bloc.
   */
  readonly rendu?: string | null;
}

export const AVANT_APERCU = "avant_apercu";

async function blocage(e: EntreeEligibilite): Promise<string | null> {
  const { adresse, empreinte } = e.choix;
  const basse = normalizeEmail(adresse);
  if (
    basse.startsWith("erased:") ||
    basse.endsWith("@anonymise.invalid") ||
    hashEmailForLookup(adresse) !== empreinte
  ) {
    return BLOCAGES.effacee;
  }
  const personne = await suivrePersonne({
    empreintes: [empreinte, ...e.choix.empreintesDeLaPersonne],
    contactId: e.choix.contactId,
    fiche: e,
    adresses: [adresse],
  });
  if (personne === null) return BLOCAGES.verification;
  const { empreintes } = personne;
  const oppositions = await prisma.emailOpposition.findMany({
    where: { emailHash: { in: empreintes } },
    select: { effacementDemandeLe: true },
  });
  if (oppositions.some((o) => o.effacementDemandeLe !== null)) return BLOCAGES.effacement;
  if (oppositions.length > 0) return BLOCAGES.oppose;
  // La demande d'abord : sa phrase est la plus précise (un stagiaire anonymisé a les deux).
  if (await suppressionDemandee(personne.stagiaires)) return BLOCAGES.effacement;
  if (personne.ficheVidee) return BLOCAGES.personneEffacee;
  const trace = await lireTrace(personne);
  if (trace === "effacement") return BLOCAGES.personneEffacee;
  if (trace === "opposition") return BLOCAGES.oppose;
  if (trace === "inconnu") return BLOCAGES.verification;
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
  const information = await informationDue({
    ...e.choix,
    empreintesDeLaPersonne: empreintes,
    clientId: e.clientId,
  });
  if (information.due) {
    if (information.origine === null) {
      if (information.effacee) return BLOCAGES.personneEffacee;
      return surPlusieursFiches(await chercher(adresse, empreinte))
        ? BLOCAGES.plusieursFiches
        : BLOCAGES.origineInconnue;
    }
    if (e.rendu !== AVANT_APERCU && !blocInformationPresent(e.rendu)) return BLOCAGES.information;
  }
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
