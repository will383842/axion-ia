/**
 * Double envoi du formulaire de contact : double clic, deux onglets, nouvel essai après une panne.
 *
 * Deux envois de la MÊME demande (tous les champs égaux) en moins de cinq minutes ne créent qu'une
 * ligne. Un seul champ différent, ou un envoi plus tardif, est une autre demande : elle est créée.
 *
 * Trois étages :
 *   1. dans un même serveur, le second envoi attend le premier et reçoit la même réponse
 *      (`partagerEnvoi`) ;
 *   2. entre deux serveurs (mise en ligne) ou après un arrêt, un verrou de transaction Postgres et
 *      la clé rangée dans `submissions.idempotency_key` retrouvent la ligne (`creerOuRetrouver`) ;
 *   3. l'appelant rejoue alors les suites sur CETTE ligne : chacune porte un identifiant tiré de la
 *      demande, donc ce qui est déjà parti ne repart pas, et ce qui manquait part.
 *
 * 🔑 Jamais une demande perdue : si le verrou ou la recherche échoue, la demande est créée.
 */

import { createHmac, randomBytes } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { secretEmpreinte } from "@/lib/security/empreinte-secret";
import type { Prisma, Submission } from "../../../prisma/generated/client";

/** Au plus la durée de l'anti-doublon des alertes (`notify`, 300 s) : au-delà, l'alerte repartirait. */
export const FENETRE_DOUBLE_ENVOI_MS = 5 * 60 * 1000;

/** Un envoi bloqué depuis plus longtemps n'est plus attendu : le suivant passe par la base. */
const ATTENTE_MAX_MS = 30_000;

/**
 * Empreinte de la demande, ou `null` (aucun anti-doublon) si aucun secret n'est disponible. HMAC et
 * non simple hachage : la base ne doit pas permettre de vérifier une adresse ou un message supposés.
 */
export function empreinteDemande(champs: unknown): string | null {
  try {
    const secret =
      secretEmpreinte() ?? (process.env.NODE_ENV === "production" ? undefined : "dev-double-envoi");
    if (!secret) return null;
    return createHmac("sha256", secret)
      .update(`contact-double-envoi-v1:${JSON.stringify(champs)}`)
      .digest("hex")
      .slice(0, 40);
  } catch {
    return null;
  }
}

let enCours: { cle: string; depuis: number; reponse: Promise<unknown> }[] = [];

/** Même serveur : un envoi identique déjà en cours rend SA réponse, sans rien refaire. */
export function partagerEnvoi<T>(cle: string | null, envoyer: () => Promise<T>): Promise<T> {
  if (!cle) return envoyer();
  const deja = enCours.find((envoi) => envoi.cle === cle);
  if (deja && Date.now() - deja.depuis < ATTENTE_MAX_MS) return deja.reponse as Promise<T>;
  const reponse = envoyer().finally(() => {
    enCours = enCours.filter((envoi) => envoi.reponse !== reponse);
  });
  enCours = [...enCours.filter((envoi) => envoi.cle !== cle), { cle, depuis: Date.now(), reponse }];
  return reponse;
}

/** Crée la demande, ou retrouve la même si elle vient d'être enregistrée (`reprise`). */
export async function creerOuRetrouver(
  empreinte: string | null,
  donnees: Prisma.SubmissionCreateInput & { contactEmailHash: string | null },
): Promise<{ submission: Submission; reprise: boolean }> {
  // Clé de personne écrite en toutes lettres à chaque création : sans elle, la ligne est introuvable
  // par son adresse, donc ni exportable ni effaçable. Forme `clé: valeur` : la garde ne lit pas l'abrégée.
  if (!empreinte) {
    const submission = await prisma.submission.create({
      data: { ...donnees, contactEmailHash: donnees.contactEmailHash },
    });
    return { submission, reprise: false };
  }
  const prefixe = `contact:${empreinte}:`;
  const data = { ...donnees, idempotencyKey: `${prefixe}${randomBytes(4).toString("hex")}` };
  let creationTentee = false;
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${prefixe}))`;
      const existante = await tx.submission.findFirst({
        where: {
          idempotencyKey: { startsWith: prefixe },
          submittedAt: { gte: new Date(Date.now() - FENETRE_DOUBLE_ENVOI_MS) },
          deletedAt: null,
        },
        orderBy: { submittedAt: "desc" },
      });
      if (existante) return { submission: existante, reprise: true };
      creationTentee = true;
      const submission = await tx.submission.create({
        data: { ...data, contactEmailHash: donnees.contactEmailHash },
      });
      return { submission, reprise: false };
    });
  } catch (err) {
    // Une création tentée a pu aboutir : la refaire risquerait un doublon. La personne est prévenue.
    if (creationTentee) throw err;
    const code = (err as { code?: unknown } | null)?.code;
    console.warn(
      `[unified-contact] anti-doublon indisponible (${typeof code === "string" ? code.slice(0, 16) : "sans-code"}) : demande créée sans lui`,
    );
    const submission = await prisma.submission.create({
      data: { ...data, contactEmailHash: donnees.contactEmailHash },
    });
    return { submission, reprise: false };
  }
}
