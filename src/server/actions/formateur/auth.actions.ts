"use server";

/**
 * Espace formateur — actions d'authentification passwordless (2026-06-13).
 *
 * `sendFormateurMagicLinkAction` : reçoit un e-mail, et SI un formateur actif
 * porte cet e-mail, lui envoie un lien de connexion magique. Réponse TOUJOURS
 * générique (anti-énumération d'e-mails), rendue avant la recherche de l'adresse.
 * Rate-limité par IP, puis par e-mail.
 *
 * `logoutFormateurAction` : ferme la session et supprime son cookie.
 */

import { redirect } from "next/navigation";
import { z } from "zod";
import { executerApresReponse } from "@/lib/apres-reponse";
import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { signalerLienNonEnvoye } from "@/server/email/signaler-lien-non-envoye";
import { enqueueEmail } from "@/server/queue/queues";
import { createFormateurMagicLink } from "@/server/formateur/magic-link";
import { buildFormateurMagicLinkUrl, FORMATEUR_CONNEXION_PATH } from "@/server/formateur/routes";
import { clearFormateurCookie } from "@/server/formateur/cookie";
import { fermerSessionFormateur } from "@/server/formateur/fermer-session";
import { accesFormateur } from "@/server/formateur/acces-apres-fin";

export interface FormateurAuthState {
  readonly ok: boolean;
  readonly message: string;
}

/**
 * Message générique renvoyé que l'e-mail existe ou non (anti-énumération).
 *
 * 🔴 Constat du 2026-07-28, vécu par Will. Au-delà de 5 demandes en 15 minutes,
 * la limite anti-abus court-circuite l'envoi — et renvoie CE MÊME message de
 * succès, délibérément, pour ne pas révéler si l'adresse a un compte. Effet de
 * bord : la personne réessaie, chaque essai lui confirme qu'un lien « vient
 * d'être envoyé », et plus elle insiste plus elle prolonge son propre blocage.
 * Aucun moyen de comprendre, ni pour elle ni pour l'administrateur.
 *
 * La seconde phrase est affichée DANS TOUS LES CAS, y compris quand l'envoi a
 * réussi. C'est ce qui la rend inoffensive : elle n'apprend rien à qui sonde des
 * adresses, puisqu'elle ne varie jamais — et elle donne au formateur réel la
 * seule information qui le débloque.
 */
const GENERIC_MESSAGE =
  "Si un compte formateur correspond à cette adresse, un lien de connexion vient d'être envoyé. " +
  "Vérifiez votre boîte (et vos spams). Le lien est valable 15 minutes. " +
  "Si vous en avez déjà demandé plusieurs, patientez un quart d'heure avant de réessayer : " +
  "au-delà de cinq demandes rapprochées, les envois suivants sont suspendus.";

const emailSchema = z.string().trim().toLowerCase().email();

export async function sendFormateurMagicLinkAction(
  _prev: FormateurAuthState | undefined,
  formData: FormData,
): Promise<FormateurAuthState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) {
    return { ok: false, message: "Adresse e-mail invalide." };
  }
  const email = parsed.data;
  const ip = await getClientIp();

  // Envoi d'e-mails = coûteux + anti-abus. Message générique même si refusé (pas d'oracle).
  const rlIp = await checkRateLimit(`formateur:magic:ip:${ip}`, {
    limit: 10,
    windowSec: 900,
    surPanne: "refuser",
  });
  if (!rlIp.allowed) return { ok: true, message: GENERIC_MESSAGE };
  // Une IP déjà refusée ne doit pas consommer le quota de l'adresse visée.
  const rlEmail = await checkRateLimit(`formateur:magic:email:${email}`, {
    limit: 5,
    windowSec: 900,
    surPanne: "refuser",
  });
  if (!rlEmail.allowed) return { ok: true, message: GENERIC_MESSAGE };

  // Après la réponse, recherche comprise : la durée ne dit pas si l'adresse est connue.
  executerApresReponse(() => envoyerLienFormateur(email, ip), "formateur:lien");

  return { ok: true, message: GENERIC_MESSAGE };
}

/** Crée et envoie le lien si l'adresse ouvre un accès formateur ; sinon ne fait rien. */
async function envoyerLienFormateur(email: string, ip: string): Promise<void> {
  const trainer = await prisma.trainer.findUnique({
    where: { email },
    select: {
      id: true,
      prenom: true,
      nom: true,
      actif: true,
      statut: true,
      finCollaborationAt: true,
    },
  });

  // Lot E (M14) — un indépendant dont la collaboration est close garde un accès en
  // lecture (interrupteur `formateurs.fin_collaboration`) : il reçoit aussi le lien.
  if (!trainer || (await accesFormateur(trainer)) === null) return;

  const token = await createFormateurMagicLink(trainer.id, ip);
  const envoi = await enqueueEmail("formateur-magic-link", email, "fr", {
    magicLink: buildFormateurMagicLinkUrl(token),
    prenom: trainer.prenom || undefined,
    expiresInMin: 15,
  });
  signalerLienNonEnvoye(envoi, { origine: "formateur:lien", destinataireId: trainer.id });
}

/**
 * Déconnexion : ferme la session côté serveur, efface le cookie, puis renvoie vers la connexion.
 * Posté par le formulaire serveur de la coquille (aucun JavaScript client) : c'est donc
 * l'action qui redirige, plus le bouton.
 */
export async function logoutFormateurAction(): Promise<void> {
  await fermerSessionFormateur();
  await clearFormateurCookie();
  redirect(FORMATEUR_CONNEXION_PATH);
}
