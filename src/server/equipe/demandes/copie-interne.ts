/**
 * Copie interne d'un message écrit depuis la page d'un collaborateur.
 *
 * Le collaborateur ne reçoit le message que sous conditions (SIRET, entreprise libre, interrupteur) ;
 * Axion-IA.com, lui, doit TOUJOURS en avoir une copie complète, avec le collaborateur identifié.
 *
 * RGPD : la copie part par le gabarit `alerte-demande-client` (boîte des alertes de clients), dont le
 * payload est masqué en bloc avant Sentry (`sanitizeJobData`). Elle remplace, pour cette catégorie,
 * le doublon générique (`doublerAlerteClient` ne double pas un message qui porte `pageDe`) : un seul
 * e-mail interne par message. Idempotence : `equipe-copie-interne-<submissionId>`.
 *
 * Jamais bloquant : cette fonction ne lève pas. Un échec est journalisé avec son MOTIF SEUL (jamais
 * de donnée personnelle) et envoyé à Sentry de même.
 */
import * as Sentry from "@sentry/nextjs";
import { destinataireAlertesClients } from "@/lib/destinataires-internes";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { formatParisDateTime } from "@/server/notifications/format";
import { lienConsole } from "@/server/notifications/personne";
import { resoudreFicheEquipe } from "@/lib/equipe/collaborateurs";
import { collaborateurSollicitable } from "@/server/reviews/collaborateur-actif";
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
  email?: string | null;
  telephone?: string | null;
  /** Ville du collaborateur (`TeamMember.locationLabel`) ; à défaut, lue avec son nom. */
  villeCollaborateur?: string | null;
  /** La ligne « 👤 Qui appelle : … » de la demande ; absente quand le régime d'appel est éteint (texte inchangé). */
  quiAppelle?: string | null;
}

/** Caractères de contrôle, retours à la ligne et séparateurs Unicode : jamais dans un objet d'e-mail. */
const CONTROLE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g;
export const nettoyerNom = (v: string): string =>
  v.replace(CONTROLE, " ").replace(/\s+/g, " ").trim();

/**
 * Repli `/contact?depuis=equipe-<slug>` : la source `equipe-page:<slug>` retrouve le membre publié
 * et son apporteur. Introuvable ou en erreur : `null` (jamais d'exception).
 */
export async function resoudreMembreDepuisSource(
  source: string | undefined | null,
): Promise<{ slug: string; apporteurId: string } | null> {
  const m = /^equipe-page:([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(source ?? "");
  if (!m) return null;
  try {
    const r = await resoudreFicheEquipe(m[1]!);
    if (!r || r.type !== "membre") return null;
    const ligne = await prisma.teamMember.findFirst({
      where: { slug: m[1]!, apporteurReseauId: { not: null } },
      select: { apporteurReseauId: true },
    });
    if (!ligne?.apporteurReseauId) return null;
    // Échec fermé : apporteur parti ou lecture en échec → pas de rattachement (la demande reste enregistrée).
    if (!(await collaborateurSollicitable(ligne.apporteurReseauId))) return null;
    return { slug: m[1]!, apporteurId: ligne.apporteurReseauId };
  } catch {
    return null;
  }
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

async function villeDuCollaborateur(slug: string): Promise<string> {
  try {
    const m = await prisma.teamMember.findFirst({
      where: { slug },
      select: { locationLabel: true },
    });
    return nettoyerNom(m?.locationLabel ?? "");
  } catch {
    return "";
  }
}

export async function envoyerCopieInterne(
  args: ArgsCopieInterne,
): Promise<{ mis: boolean; nom: string }> {
  let nom = "";
  try {
    nom = nettoyerNom(await nomApporteur(args.apporteurId));
    const villeCollab =
      args.villeCollaborateur !== undefined
        ? nettoyerNom(args.villeCollaborateur ?? "")
        : await villeDuCollaborateur(args.slug);
    const champ = (libelle: string, v: string | null | undefined): string | null =>
      v && v.trim() ? `${libelle} : ${v.trim()}` : null;
    const lignes = [
      champ("Nom", args.visiteur),
      champ("E-mail", args.email),
      champ("Téléphone", args.telephone),
      champ("Ville du client", args.ville),
      champ("Entreprise", args.entreprise),
      `Collaborateur : ${nom || "non lisible"} (${args.slug})`,
      champ("Ville du collaborateur", villeCollab),
      args.quiAppelle ? args.quiAppelle : null,
      `Identifiant de l'apporteur : ${args.apporteurId}`,
      `Message :\n${args.message}`,
    ].filter((l): l is string => l !== null);
    const r = await enqueueEmail(
      "alerte-demande-client",
      destinataireAlertesClients(),
      "fr",
      {
        canal: "message",
        typeDemande: "Message depuis la page d'un collaborateur",
        nom: args.visiteur,
        collaborateur: nom || args.slug,
        recuLe: formatParisDateTime(new Date()),
        lignes,
        consoleUrl: lienConsole(`apporteurs/${args.apporteurId}`),
      },
      {
        jobId: jobIdCopieInterne(args.submissionId),
        entityType: "Submission",
        entityId: args.submissionId,
        clientId: null,
      },
    );
    if (!r.enqueued) {
      const motif = r.retenu
        ? "retenu"
        : r.corbeilleIndisponible
          ? "corbeille indisponible"
          : r.essaiBloque
            ? "essai bloqué"
            : r.garePourValidation
              ? "garé au lieu de partir"
              : "non enfilé";
      console.warn("[equipe-copie-interne] non partie :", motif);
      Sentry.captureMessage(`equipe-copie-interne non partie : ${motif}`, {
        level: "warning",
        tags: { action: "traiterContactUnifie", step: "copie-interne" },
      });
    }
    return { mis: r.enqueued === true, nom };
  } catch (err) {
    console.error(
      "[equipe-copie-interne] non mise en file :",
      err instanceof Error ? err.name : "erreur",
    );
    Sentry.captureMessage(
      `equipe-copie-interne non mise en file : ${err instanceof Error ? err.name : "erreur"}`,
      {
        level: "error",
        tags: { action: "traiterContactUnifie", step: "copie-interne" },
      },
    );
    return { mis: false, nom };
  }
}
