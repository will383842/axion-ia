// L'e-mail « après notre échange » — les deux actions de la console (2026-12-08).
//
//   · `apercuApresEchangeAction` rend l'e-mail EXACT (vrai gabarit, prénom, pièces) sans rien
//     envoyer, ni déposer sur R2, ni écrire ;
//   · `envoyerApresEchangeAction` le met en file — une fois par personne (`apres-echange.ts`).
//
// 🔑 RIEN NE PART SUR UN SEUL CLIC : l'envoi exige `confirmer: true`, que seul le bouton
// « Confirmer l'envoi » de l'aperçu pose ; le serveur le revérifie.
// Droits : le même niveau que la contresignature (`peutEngager(role, "contresigner")`) — l'e-mail
// engage le candidat à demander un contrat. Contrôlés ICI ; l'écran ne fait que masquer le bouton.
// Journal : `apporteur.apres_echange_envoye`, sans donnée personnelle (ni adresse, ni nom, ni mot).

"use server";

import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { adminPath } from "@/lib/admin-path";
import type { ApercuLecteur } from "@/lib/email/apercu-lecteur";
import { apercuMasque } from "@/features/apporteurs-reseau/apercu-masque";
import { protegerAction } from "@/features/apporteurs-reseau/proteger-action";
import { peutEngager } from "@/server/auth/habilitations";

import {
  MOT_PERSONNEL_MAX_APRES_ECHANGE,
  envoyerApresEchange,
  preparerApresEchange,
  type ResultatEnvoiApresEchange,
} from "./apres-echange";

export type ApercuApresEchange =
  | { ok: false; message: string }
  | {
      ok: true;
      email: { sujet: string; html: string; destinataire: string; apercu: ApercuLecteur };
      /** Avertissement non bloquant (aucun échange passé enregistré). */
      avertissement: string | null;
      /** Pièces fabriquées au moment de l'envoi (non encore déposées : l'aperçu ne dépose rien). */
      piecesFabriquees: string[];
      /** Pièces qui manquent : l'e-mail part sans elles. */
      manques: string[];
    };

export type EnvoiApresEchange = { ok: true; message: string } | { ok: false; message: string };

const REFUS_DROITS =
  "L'envoi de cet e-mail est réservé à l'administrateur : il engage le candidat à demander un contrat.";

const schema = z.object({
  submissionId: z.string().uuid(),
  motPersonnel: z.string().max(MOT_PERSONNEL_MAX_APRES_ECHANGE).optional(),
});

async function sessionAutorisee(): Promise<{ id: string } | string> {
  const session = await auth();
  if (!session?.user?.id) return "Session expirée : reconnectez-vous.";
  const role = (session.user as { role?: string }).role;
  if (!peutEngager(role, "contresigner")) return REFUS_DROITS;
  return { id: session.user.id };
}

/** L'aperçu de l'e-mail : rien n'est envoyé, rien n'est déposé, rien n'est écrit. */
export async function apercuApresEchangeAction(input: {
  submissionId: string;
  motPersonnel?: string | null;
}): Promise<ApercuApresEchange> {
  const qui = await sessionAutorisee();
  if (typeof qui === "string") return { ok: false, message: qui };
  const lu = schema.safeParse({
    submissionId: input.submissionId,
    motPersonnel: (input.motPersonnel ?? "").trim() || undefined,
  });
  if (!lu.success)
    return { ok: false, message: "Demande invalide : fiche ou mot personnel illisible." };

  return protegerAction(
    "apres-echange-apercu",
    async (): Promise<ApercuApresEchange> => {
      const prep = await preparerApresEchange({
        submissionId: lu.data.submissionId,
        motPersonnel: lu.data.motPersonnel ?? null,
        pourEnvoi: false,
      });
      if (!prep.ok) return prep;
      // Même rendu que le worker ; ce qui sort vers la console est masqué et inerte.
      const rendu = await apercuMasque(
        prep.envoi.gabarit,
        prep.envoi.locale,
        prep.envoi.payload,
        prep.envoi.destinataire,
        prep.envoi.attachments,
      );
      return {
        ok: true,
        email: {
          sujet: rendu.sujet,
          html: rendu.html,
          destinataire: rendu.destinataire,
          apercu: rendu.apercu,
        },
        avertissement: prep.avertissement,
        piecesFabriquees: prep.envoi.attachments
          .filter((a) => a.r2Key.includes("/generes/"))
          .map((a) => a.filename),
        manques: prep.manques,
      };
    },
    "L'aperçu n'a pas pu être préparé. Réessayez dans un instant.",
  );
}

function phraseEnvoi(r: ResultatEnvoiApresEchange): { ok: boolean; texte: string } {
  switch (r.statut) {
    case "envoye":
      return { ok: true, texte: "L'e-mail est parti." };
    case "en-validation":
      return { ok: true, texte: "L'e-mail attend dans « Envois à valider »." };
    case "retenu":
      return {
        ok: false,
        texte: "L'e-mail n'est PAS parti : l'adresse est retenue (opposition ou adresse invalide).",
      };
    case "file-indisponible":
      return {
        ok: false,
        texte:
          "L'e-mail n'est PAS parti : la file d'envoi ne répond pas. Réessayez dans un instant.",
      };
  }
}

/** L'envoi, après « Confirmer l'envoi » : une fois par personne. */
export async function envoyerApresEchangeAction(input: {
  submissionId: string;
  motPersonnel?: string | null;
  confirmer?: boolean;
}): Promise<EnvoiApresEchange> {
  const qui = await sessionAutorisee();
  if (typeof qui === "string") return { ok: false, message: qui };
  // Rien ne part sans la confirmation de l'aperçu : le serveur la revérifie.
  if (input.confirmer !== true) {
    return { ok: false, message: "Confirmez l'envoi depuis l'aperçu : rien n'est parti." };
  }
  const lu = schema.safeParse({
    submissionId: input.submissionId,
    motPersonnel: (input.motPersonnel ?? "").trim() || undefined,
  });
  if (!lu.success)
    return { ok: false, message: "Demande invalide : fiche ou mot personnel illisible." };

  return protegerAction(
    "apres-echange-envoi",
    async (): Promise<EnvoiApresEchange> => {
      const prep = await preparerApresEchange({
        submissionId: lu.data.submissionId,
        motPersonnel: lu.data.motPersonnel ?? null,
        pourEnvoi: true,
      });
      if (!prep.ok) return prep;
      const r = await envoyerApresEchange(prep);
      const phrase = phraseEnvoi(r);
      if (phrase.ok) {
        // Le journal ne porte AUCUNE donnée personnelle : ni adresse, ni nom, ni mot personnel.
        try {
          await prisma.activityLog.create({
            data: {
              adminUserId: qui.id,
              action: "apporteur.apres_echange_envoye",
              targetType: "submission",
              targetId: prep.fiche.id,
              changes: {
                statut: r.statut,
                pieces: prep.envoi.payload["piecesJointes"] ?? [],
                motPersonnel: typeof prep.envoi.payload["motPersonnel"] === "string",
              },
            },
          });
        } catch (err) {
          Sentry.captureException(err, { tags: { action: "apres-echange", step: "journal" } });
        }
        revalidatePath(adminPath("fr", "contacts/commercial"));
        revalidatePath(adminPath("fr", `contacts/commercial/${prep.fiche.id}`));
      }
      const manque =
        phrase.ok && prep.manques.length > 0
          ? ` Non joint (indisponible) : ${prep.manques.join(", ")}.`
          : "";
      return { ok: phrase.ok, message: `${phrase.texte}${manque}` };
    },
    "L'e-mail n'a pas pu être envoyé. Réessayez dans un instant.",
  );
}
