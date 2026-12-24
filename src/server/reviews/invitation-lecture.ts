// Lecture d'une invitation d'avis à partir de son lien (`/avis/donner/<id>/<jeton>` et
// `/avis/collaborateur/<id>/<jeton>`). Vérifie, dans cet ordre : forme de l'identifiant,
// signature du jeton, existence, public visé, utilisée, révoquée, expirée.
// Une signature fausse est toujours « invalide ». Une signature JUSTE dont l'échéance est passée n'ouvre
// jamais le formulaire : la ligne est lue seulement pour dire l'état réel (utilisée, révoquée, expirée).
// Aucune donnée de personne n'est écrite dans un journal.

import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../../prisma/generated/client";
import { verifierInvitation, type PublicInvitation } from "@/lib/reviews/jeton-invitation";

export type EtatInvitation = "invalide" | "utilisee" | "revoquee" | "expiree" | "indisponible";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SELECTION = {
  id: true,
  publicCible: true,
  role: true,
  offre: true,
  emailEnc: true,
  prenomEnc: true,
  entreprise: true,
  dateExperience: true,
  entiteType: true,
  entiteId: true,
  utiliseeAt: true,
  revoqueeAt: true,
  expireAt: true,
} as const;

export type InvitationLue = Prisma.ReviewInvitationGetPayload<{ select: typeof SELECTION }>;

export type LectureInvitation =
  { ok: true; invitation: InvitationLue } | { ok: false; etat: EtatInvitation };

/**
 * La signature seule, sans l'échéance : même calcul et même comparaison à temps constant, à l'instant 0 où
 * aucune échéance n'est passée. Ne donne AUCUN droit : sert à dire « expiré » plutôt qu'« invalide ».
 */
const signatureJuste = (id: string, jeton: string): boolean => verifierInvitation(id, jeton, 0);

export async function lireInvitation(
  id: string,
  jeton: string,
  publicAttendu: PublicInvitation,
): Promise<LectureInvitation> {
  if (!UUID.test(id)) return { ok: false, etat: "invalide" };
  const valable = verifierInvitation(id, jeton);
  if (!valable && !signatureJuste(id, jeton)) return { ok: false, etat: "invalide" };
  let ligne: InvitationLue | null;
  try {
    ligne = await prisma.reviewInvitation.findUnique({
      where: { id: id.toLowerCase() },
      select: SELECTION,
    });
  } catch {
    // table absente (migration pas encore passée) ou base injoignable
    return { ok: false, etat: "indisponible" };
  }
  // Un jeton de collaborateur ne vaut pas sur la page client, et inversement.
  if (!ligne || ligne.publicCible !== publicAttendu) return { ok: false, etat: "invalide" };
  if (ligne.utiliseeAt) return { ok: false, etat: "utilisee" };
  if (ligne.revoqueeAt) return { ok: false, etat: "revoquee" };
  if (!valable || ligne.expireAt.getTime() <= Date.now()) return { ok: false, etat: "expiree" };
  return { ok: true, invitation: ligne };
}

/** Texte clair et court, pour la page d'explication. */
export const MESSAGES_ETAT: Readonly<Record<EtatInvitation, { titre: string; texte: string }>> = {
  invalide: {
    titre: "Ce lien ne fonctionne pas",
    texte:
      "Il est peut-être incomplet. Essayez de l'ouvrir depuis le message d'origine. Vous pouvez aussi nous écrire : nous vous en enverrons un nouveau.",
  },
  utilisee: {
    titre: "Vous avez déjà donné votre avis",
    texte: "Merci, nous l'avons bien reçu. Il sera publié après relecture par notre équipe.",
  },
  revoquee: {
    titre: "Ce lien n'est plus actif",
    texte: "Cette demande d'avis a été retirée. Vous n'avez rien à faire.",
  },
  expiree: {
    titre: "Ce lien a expiré",
    texte: "Il n'est plus valable. Vous pouvez nous écrire : nous vous en enverrons un nouveau.",
  },
  indisponible: {
    titre: "Page momentanément indisponible",
    texte: "Merci de réessayer dans quelques minutes.",
  },
};
