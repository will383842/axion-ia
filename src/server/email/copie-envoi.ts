/**
 * Copie d'un e-mail TEL QU'IL EST PARTI (2026-09-27, décision Will).
 *
 * Appelée par le worker d'envoi APRÈS l'accord du relais et la clôture du
 * journal : on garde l'objet, le HTML et le texte que le worker vient de
 * rendre — pas un re-rendu ultérieur, qui dirait ce que le gabarit est devenu
 * et non ce que la personne a reçu.
 *
 * ## Best-effort, sans exception
 *
 * Aucune fonction de ce module ne lève. L'e-mail est déjà parti quand elle
 * s'exécute : lever ferait rejouer le job par BullMQ, donc RENVOYER l'e-mail.
 * Un échec d'écriture est journalisé en console et remonté à Sentry, puis on
 * continue. C'est aussi ce qui rend la fenêtre app/worker sans danger : le
 * worker peut atterrir avant que la migration ne crée la table.
 *
 * ## Ce qui est écrit
 *
 * · les liens personnels MASQUÉS (`masquerSecretsEmail`) — la console ne doit
 *   pas pouvoir rejouer une signature, un émargement ou une connexion ;
 * · les NOMS des pièces jointes, jamais leur contenu.
 *
 * Durée : aucune suppression automatique (la purge de rétention a été
 * retirée) ; conservée tant que la relation dure, puis le temps des délais
 * légaux de réclamation. Effacement art. 17 : supprimée
 * (`eraseEmailTracesForEmail`) — sauf, interrupteur
 * `qualiopi.dossier_session.actif` allumé, la copie d'un e-mail DE FORMATION,
 * gardée 5 ans, adresse masquée (chantier QNC, L11). Export art. 15 : rendue
 * (`api/gdpr-export`).
 */

import { prisma } from "@/lib/prisma";
import { GABARITS_A_CODE_UNIQUE } from "@/lib/email/gabarits-a-code";
import { masquerCode } from "@/server/email/code-en-file";
import { masquerSecretsEmail } from "@/lib/email/masquer-secrets";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import { EmailLogStatus } from "../../../prisma/generated/client";
import { lireEtatDossierSession } from "@/server/qualiopi/dossier-session/interrupteur";

function estStub(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") === true;
}

/**
 * Gabarits dont le contenu transmet les coordonnées d'UNE AUTRE personne que leur destinataire
 * (E4a : « Une entreprise a écrit depuis votre page », adressé au collaborateur). L'effacement
 * d'une copie se fait par l'adresse du DESTINATAIRE (`eraseEmailTracesForEmail`) : la personne
 * dont les coordonnées sont dans le message ne pourrait jamais les faire effacer. La copie
 * garde donc l'objet, jamais le contenu.
 */
const GABARITS_COPIE_SANS_COORDONNEES: ReadonlySet<string> = new Set([
  "apporteur-demande-via-page",
]);

export const CONTENU_NON_CONSERVE_COORDONNEES =
  "[Contenu non conservé : coordonnées d'une demande transmises au collaborateur]";

export interface CopieEnvoi {
  /** Identifiant du job BullMQ — c'est par lui que la ligne du journal se retrouve. */
  jobId: string | undefined;
  subject: string;
  html: string;
  text: string;
  /** Noms des pièces jointes (le binaire n'est jamais copié). */
  attachmentNames?: readonly string[] | undefined;
  /** Le gabarit envoyé : certains portent un code à usage unique, masqué dans la copie. */
  template?: string | undefined;
  /** La valeur exacte du code, masquée où qu'elle soit (même collée à un mot). */
  codeAMasquer?: string | null | undefined;
}

/**
 * Écrit la copie de l'e-mail envoyé, rattachée à sa ligne `email_logs`.
 *
 * @returns `true` si la copie est écrite, `false` sinon (stub, pas de job,
 *   ligne introuvable, échec d'écriture) — jamais d'exception.
 */
export async function enregistrerCopieEnvoi(copie: CopieEnvoi): Promise<boolean> {
  if (estStub()) return false;
  // Sans identifiant de job, rien ne relie l'envoi à SA ligne : deviner par
  // destinataire et gabarit rattacherait la copie au mauvais envoi.
  if (!copie.jobId) return false;
  try {
    const ligne = await prisma.emailLog.findFirst({
      where: { jobId: copie.jobId, status: EmailLogStatus.sent },
      orderBy: { sentAt: "desc" },
      select: { id: true },
    });
    if (!ligne) return false;
    const aCode = copie.template !== undefined && GABARITS_A_CODE_UNIQUE.has(copie.template);
    const sansCoordonnees =
      copie.template !== undefined && GABARITS_COPIE_SANS_COORDONNEES.has(copie.template);
    const masque = masquerSecretsEmail({
      subject: aCode ? masquerCode(copie.subject, copie.codeAMasquer ?? null) : copie.subject,
      html: sansCoordonnees
        ? CONTENU_NON_CONSERVE_COORDONNEES
        : aCode
          ? masquerCode(copie.html, copie.codeAMasquer ?? null)
          : copie.html,
      text: sansCoordonnees
        ? CONTENU_NON_CONSERVE_COORDONNEES
        : aCode
          ? masquerCode(copie.text, copie.codeAMasquer ?? null)
          : copie.text,
    });
    const donnees = {
      subject: masque.subject.slice(0, 998),
      html: masque.html,
      text: masque.text,
      attachmentNames: [...(copie.attachmentNames ?? [])],
      secretsMasques: masque.masques,
    };
    // Chantier QNC, L11 — interrupteur `actif` : la copie est en CRÉATION
    // SEULE. Elle est la preuve de ce que la personne a reçu ; un job rejoué
    // qui la réécrirait y mettrait ce que le gabarit est devenu depuis. La
    // première copie fait foi : une seconde écriture (P2002) est un no-op.
    // Sans cible de session ici, `essai` n'agit pas (doctrine du socle).
    if ((await lireEtatDossierSession()) === "actif") {
      try {
        await prisma.emailLogContent.create({ data: { emailLogId: ligne.id, ...donnees } });
      } catch (e) {
        if ((e as { code?: unknown } | null)?.code !== "P2002") throw e;
      }
      return true;
    }
    // `upsert` : un job rejoué dont la ligne serait déjà copiée ne lève pas.
    await prisma.emailLogContent.upsert({
      where: { emailLogId: ligne.id },
      create: { emailLogId: ligne.id, ...donnees },
      update: donnees,
    });
    return true;
  } catch (e) {
    console.error(
      `[copie-envoi] copie non conservée (job ${copie.jobId}) — l'envoi, lui, est parti :`,
      e instanceof Error ? e.message : String(e),
    );
    // P2021 = « la table n'existe pas » : c'est la fenêtre attendue où le
    // worker (bâti en ~3 min) tourne avant que l'app (≈ 50 min) n'ait joué la
    // migration. Un rapport Sentry par e-mail pendant une heure ne dirait rien
    // qu'on ne sache déjà ; la console le dit, Sentry garde les vraies pannes.
    if ((e as { code?: unknown } | null)?.code !== "P2021") {
      captureWorkerError("email", "emails", undefined, e);
    }
    return false;
  }
}
