/**
 * I2-3 — aperçu exact d'un e-mail de la file « E-mails à valider ».
 *
 * L'aperçu appelle `renderEmailTemplate` comme le worker le fera : même gabarit, même
 * langue, même charge (`chargeApprouvee`, la fonction de l'approbation), vrai destinataire,
 * mêmes pièces jointes. L'objet est forcé comme à l'envoi (`objetApprouve`). Avant de quitter le
 * serveur, objet, HTML et texte passent par `masquerSecretsEmail`, puis les liens par
 * `rendreLiensInertes` : le navigateur de la console ne reçoit ni jeton ni lien cliquable.
 *
 * Lien de signature créé à l'envoi : l'aperçu ne le crée pas. Il pose à sa place une adresse
 * factice (`payloadPourEnvoi`, la fonction de l'envoi), masquée comme un vrai lien.
 *
 * Ce module n'est PAS un point d'entrée : la seule action est `apercuEmailEnAttenteAction`
 * (`email-outbox.ts`), qui exige la session avant de l'appeler.
 *
 * Droits : ceux de l'approbation (droit d'écriture, gabarits formateur réservés au super-admin,
 * accès aux échanges pour un devis ou un suivi de rendez-vous), plus `refusCorpsApporteur`.
 * Lecture seule : rien n'est écrit, rien n'est mis en file, aucun lien n'est créé.
 * Jamais journalisé, jamais mis en cache : le HTML rendu porte des liens personnels.
 */

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AccesRefuse, exigerAccesEchanges } from "@/features/dossier-client/acces";
import {
  extrairePreEntete,
  rendreLiensInertes,
  type ApercuLecteur,
} from "@/lib/email/apercu-lecteur";
import { GABARITS_A_CODE_UNIQUE } from "@/lib/email/gabarits-a-code";
import { lienSignatureRefuseAuRendu } from "@/lib/email/lien-signature";
import { enveloppeExpedition } from "@/lib/email/enveloppe";
import { masquerSecretsEmail } from "@/lib/email/masquer-secrets";
import {
  GABARITS_A_PHRASE_PIECES_JOINTES,
  payloadSansAnnexesOmises,
} from "@/lib/email/templates/_annexes-jointes";
import { publicUrl } from "@/lib/public-url";
import { prefixeAdminAttendu } from "@/server/auth/garde-route-console";
import { estSuperAdmin } from "@/server/auth/habilitations";
import { codeDuPayload, masquerCode, payloadPourRendu } from "@/server/email/code-en-file";
import { chargeApprouvee, objetApprouve } from "@/server/qualiopi/emails/outbox-charge";
import { echangesExigesPar, NATURE_EMAIL_GARDE } from "@/server/qualiopi/emails/outbox-devis";
import { refusCorpsApporteur } from "@/server/email/droit-corps-email";
import { gabaritEnSommeil, MESSAGE_EMAIL_EN_SOMMEIL } from "@/server/qualiopi/financements/sommeil";
import { gabaritLitLeMessage, refusGabaritFormateur } from "@/server/email/outbox-policy";
import {
  lireMarqueur,
  payloadPourEnvoi,
} from "@/server/qualiopi/documents/signature/lien-a-l-envoi";
import type { EmailJobData } from "@/server/queue/types";

const apercuSchema = z.object({
  id: z.string().uuid(),
  sujet: z.string().trim().min(1).max(300).optional(),
  messagePersonnalise: z.string().trim().max(4000).optional(),
});

/** Forme d'un lien de signature (le bouton s'affiche), qui n'ouvre rien. Masqué avant de sortir. */
const CHEMIN_FACTICE = "/fr/portail/signer/ApercuSansLien.ApercuSansLien";

type Resultat =
  | { data: ApercuLecteur & { html: string; objet: string; lienCreeALEnvoi: boolean } }
  | { error: string };

export async function preparerApercuOutbox(
  input: z.infer<typeof apercuSchema>,
  role: string,
): Promise<Resultat> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible pendant le build" };
  }
  const parsed = apercuSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Données invalides" };
  const v = parsed.data;

  const email = await prisma.emailOutbox.findUnique({
    where: { id: v.id },
    select: {
      template: true,
      recipient: true,
      locale: true,
      payload: true,
      sujet: true,
      statut: true,
      attachments: true,
      effaceLe: true,
    },
  });
  if (!email || email.effaceLe) return { error: "Email introuvable" };

  // Avant tout rendu : un devis porte la demande du client et son lien, un suivi de
  // rendez-vous porte un texte tiré du compte rendu.
  const exige = echangesExigesPar(email.template, email.payload);
  if (exige !== null) {
    const nature = NATURE_EMAIL_GARDE[exige];
    try {
      await exigerAccesEchanges(
        () => `L'aperçu d'un e-mail ${nature} est réservé à Williams et aux administrateurs.`,
      );
    } catch (err) {
      if (err instanceof AccesRefuse) return { error: err.message };
      throw err;
    }
  }
  // Relevé ou commission d'un apporteur : le même droit que ses pièces.
  const refusApporteur = refusCorpsApporteur(email.template, role);
  if (refusApporteur) return { error: refusApporteur };
  if (gabaritEnSommeil(email.template)) return { error: MESSAGE_EMAIL_EN_SOMMEIL };
  const refusFormateur = refusGabaritFormateur(email.template, estSuperAdmin(role));
  if (refusFormateur) return { error: refusFormateur };
  if (email.statut !== "a_valider") {
    return { error: `Cet email a déjà été traité (statut : ${email.statut}).` };
  }

  // Le message n'entre dans la charge que pour un gabarit qui le lit : le champ n'existe
  // pas à l'écran pour les autres.
  const message = gabaritLitLeMessage(email.template) ? v.messagePersonnalise : undefined;
  const charge = chargeApprouvee(email.payload, message);
  const objetImpose = objetApprouve(v.sujet, email.sujet, {
    template: email.template,
    payload: charge,
  });

  const marqueur = lireMarqueur(charge);
  if (marqueur !== null && "invalide" in marqueur) {
    return { error: "E-mail incohérent : refusez-le et renvoyez depuis le devis." };
  }

  // Chargés à la demande : l'arbre des gabarits est lourd, et la page de la file n'en a besoin
  // qu'au clic sur « Voir l'e-mail ».
  const { renderEmailTemplate } = await import("@/lib/email/templates");
  const { piecesJointesPourApercu } = await import("@/server/email/pieces-jointes-apercu");

  const pieces = await piecesJointesPourApercu(
    Array.isArray(email.attachments)
      ? (email.attachments as unknown as EmailJobData["attachments"])
      : undefined,
    prefixeAdminAttendu() ?? "",
    role,
  );

  let rendu: Awaited<ReturnType<typeof renderEmailTemplate>>;
  try {
    let chargeDuRendu =
      marqueur === null ? charge : payloadPourEnvoi(charge, publicUrl(CHEMIN_FACTICE).toString());
    chargeDuRendu = payloadPourRendu(email.template, chargeDuRendu);
    // Même refus que le worker : ne pas montrer un e-mail qui ne partirait pas.
    if (lienSignatureRefuseAuRendu(email.template, chargeDuRendu)) {
      return {
        error:
          "Cet e-mail ne partirait pas : son lien de signature n'est pas à l'adresse du site. " +
          "Refusez-le et préparez-en un nouveau depuis le devis.",
      };
    }
    // Comme le worker : une annexe écartée n'est pas promise dans le texte.
    if (GABARITS_A_PHRASE_PIECES_JOINTES.has(email.template)) {
      chargeDuRendu = payloadSansAnnexesOmises(
        chargeDuRendu,
        pieces.filter((p) => p.ecartee === true).map((p) => p.nom),
      );
    }
    rendu = await renderEmailTemplate(
      email.template as Parameters<typeof renderEmailTemplate>[0],
      email.locale === "en" ? "en" : "fr",
      chargeDuRendu,
      { destinataire: email.recipient },
    );
  } catch {
    // Jamais l'erreur brute : elle peut citer la charge.
    return { error: "L'aperçu n'a pas pu être préparé pour cet e-mail." };
  }

  const code = codeDuPayload(email.template, charge);
  // Comme la copie d'envoi : le masque « six chiffres » ne vaut que pour les gabarits à code.
  const masquer = GABARITS_A_CODE_UNIQUE.has(email.template)
    ? (t: string) => masquerCode(t, code)
    : (t: string) => t;
  const masque = masquerSecretsEmail({
    subject: masquer(objetImpose?.trim() || rendu.subject),
    html: masquer(rendu.html),
    text: masquer(rendu.text),
  });
  const html = rendreLiensInertes(masque.html);
  const enveloppe = enveloppeExpedition();

  return {
    data: {
      html,
      texte: masque.text,
      objet: masque.subject,
      de: enveloppe.from,
      a: email.recipient,
      repondreA: enveloppe.replyTo,
      preEntete: extrairePreEntete(html),
      piecesJointes: pieces,
      lienCreeALEnvoi: marqueur !== null,
    },
  };
}
