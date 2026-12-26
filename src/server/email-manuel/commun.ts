/**
 * Ce que partagent le brouillon, l'aperçu, l'envoi, le rejeu et le retrait d'une pièce : les gardes
 * (acte, interrupteur), les refus et la ligne de journal.
 */

import { env } from "@/env";
import { peutEngager } from "@/server/auth/habilitations";
import { journaliser, type ClientJournal } from "@/server/journal/journaliser";

export interface ActeurBrouillon {
  readonly id: string;
  readonly role: string | null | undefined;
  readonly nom: string;
}

export type RefusEmail =
  | "acte"
  | "eteint"
  | "debit"
  | "inconnu"
  | "invalide"
  | "incomplet"
  | "neutralise"
  | "type_ferme"
  | "aucun_contact"
  | "bloque"
  | "liens"
  | "apercu_perime"
  | "autre_message"
  | "pieces"
  | "issue_inconnue"
  | "en_cours"
  | "file"
  | "file_incertaine"
  | "projet";

export interface Echec {
  readonly ok: false;
  readonly refus: RefusEmail;
  readonly message: string;
}

const MESSAGES: Readonly<Record<RefusEmail, string>> = {
  projet: "Cette prestation n'est pas celle de ce client : aucun e-mail ne part pour elle.",
  acte: "Vous n'avez pas le droit d'écrire des e-mails depuis la console.",
  eteint: "L'écriture d'e-mails depuis la console n'est pas encore en service.",
  debit: "Trop d'e-mails envoyés en peu de temps : réessayez plus tard.",
  inconnu: "E-mail introuvable.",
  invalide: "Les informations saisies sont incomplètes ou trop longues.",
  incomplet: "Ajoutez un objet et un texte avant de continuer.",
  neutralise: "Une demande d'effacement a vidé cet e-mail : il ne peut plus partir.",
  type_ferme: "L'écriture d'e-mails n'est pas encore ouverte depuis cette fiche.",
  aucun_contact: "Cette fiche n'a aucun contact avec une adresse e-mail.",
  bloque: "Aucun e-mail ne peut être envoyé à cette personne.",
  liens: "Le message contient trop d'adresses web.",
  apercu_perime:
    "Le message a changé depuis l'aperçu. Regardez l'aperçu à nouveau avant d'envoyer.",
  autre_message: "Un autre message est parti depuis ce brouillon ; celui-ci n'est pas envoyé.",
  pieces: "Une pièce jointe n'est pas prête : attendez son contrôle ou retirez-la.",
  issue_inconnue:
    "On ne sait pas si cet e-mail est parti : vérifiez dans ZeptoMail avant toute chose.",
  en_cours: "Un envoi de cet e-mail est encore en cours : réessayez dans quelques minutes.",
  file: "L'envoi n'a pas pu être lancé. Rien n'est parti : utilisez « Réessayer ».",
  file_incertaine:
    "On ne sait pas si l'envoi a été lancé : attendez quelques minutes avant de regarder l'historique.",
};

export function echec(refus: RefusEmail, message: string = MESSAGES[refus]): Echec {
  return { ok: false, refus, message };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const estUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** Les deux gardes communes : l'acte, puis l'interrupteur. `null` = autorisé. */
export function garde(acteur: ActeurBrouillon): Echec | null {
  if (!estUuid(acteur?.id)) return echec("inconnu");
  if (!peutEngager(acteur.role, "ecrire_email_manuel")) return echec("acte");
  if (env.EMAIL_MANUEL_ACTIF !== "true") return echec("eteint");
  return null;
}

export type GesteEmail =
  | "brouillon"
  | "modification"
  | "apercu"
  | "envoi"
  | "rejeu"
  | "piece_annoncee"
  | "piece_finalisee"
  | "piece_retiree";

/**
 * Une ligne de journal par geste, SANS adresse, nom, objet ni texte. Dans une transaction, passer
 * `exiger` : un refus de la base annulerait de toute façon la transaction.
 */
export async function journaliserGeste(
  client: ClientJournal,
  geste: GesteEmail,
  acteurId: string,
  emailManuelId: string,
  options: { readonly exiger?: boolean; readonly n?: number } = {},
): Promise<void> {
  await journaliser(
    client,
    {
      action: `email-manuel.${geste}`,
      targetType: "EmailManuel",
      targetId: emailManuelId,
      changes: options.n === undefined ? {} : { miseEnFile: options.n },
      session: { userId: acteurId },
    },
    { exiger: options.exiger === true },
  );
}
