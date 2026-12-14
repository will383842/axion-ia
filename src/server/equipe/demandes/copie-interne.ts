/**
 * Copie interne d'un message écrit depuis la page d'un collaborateur.
 *
 * Le collaborateur ne reçoit le message que sous conditions (SIRET, entreprise libre, interrupteur) ;
 * Axion-IA.com, lui, doit TOUJOURS en avoir une copie complète, avec l'apporteur identifié. Le gabarit
 * d'alerte interne existant (`qualiopi-alerte-interne`) est réutilisé : aucun nouveau gabarit.
 *
 * Jamais bloquant : cette fonction ne lève pas. Une erreur est journalisée (nom seul, jamais de
 * donnée personnelle) et envoyée à Sentry.
 */
import * as Sentry from "@sentry/nextjs";
import { adminPath } from "@/lib/admin-path";
import { destinataireAlertesInternes } from "@/lib/destinataires-internes";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { enqueueEmail } from "@/server/queue/queues";

export interface ArgsCopieInterne {
  submissionId: string;
  slug: string;
  apporteurId: string;
  message: string;
  /** Visiteur : nom complet (le message vient de lui, il est déjà dans la demande). */
  visiteur: string;
  entreprise?: string | null;
  ville?: string | null;
}

/** Identifiant déterministe : un seul e-mail interne par demande, même en cas de double appel. */
export function jobIdCopieInterne(submissionId: string): string {
  return `equipe-copie-interne-${submissionId}`;
}

async function nomApporteur(apporteurId: string): Promise<string> {
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { prenom: true, nom: true },
    });
    if (!a) return "";
    return [decryptPii(a.prenom), decryptPii(a.nom)].filter(Boolean).join(" ").trim();
  } catch {
    return "";
  }
}

export async function envoyerCopieInterne(
  args: ArgsCopieInterne,
): Promise<{ mis: boolean; nom: string }> {
  let nom = "";
  try {
    nom = await nomApporteur(args.apporteurId);
    const lienDemandes = `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", "collaborateurs/demandes")}`;
    const lignes = [
      `Page de : ${nom || "collaborateur non lisible"} (slug ${args.slug}, apporteurId ${args.apporteurId}).`,
      `Écrit par : ${args.visiteur}${args.entreprise ? ` · ${args.entreprise}` : ""}${args.ville ? ` · ${args.ville}` : ""}.`,
      `Message : « ${args.message} »`,
      `Demandes reçues : ${lienDemandes}`,
    ];
    const r = await enqueueEmail(
      "qualiopi-alerte-interne",
      destinataireAlertesInternes(),
      "fr",
      {
        niveau: "important",
        code: "equipe_message_page",
        titre: `Message depuis la page de ${nom || args.slug}`,
        message: lignes.join(" "),
        cibleType: "ApporteurReseau",
        cibleId: args.apporteurId,
        createdAt: new Date().toLocaleDateString("fr-FR"),
        rubrique: "apporteurs",
        chemin: `apporteurs/${args.apporteurId}`,
      },
      {
        jobId: jobIdCopieInterne(args.submissionId),
        entityType: "Submission",
        entityId: args.submissionId,
      },
    );
    return { mis: r.enqueued === true || r.garePourValidation === true, nom };
  } catch (err) {
    console.error(
      "[equipe-copie-interne] non mise en file :",
      err instanceof Error ? err.name : "erreur",
    );
    Sentry.captureException(err, {
      tags: { action: "traiterContactUnifie", step: "copie-interne" },
    });
    return { mis: false, nom };
  }
}
