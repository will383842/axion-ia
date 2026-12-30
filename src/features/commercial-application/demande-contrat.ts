// Le CLIC « Je souhaite devenir apporteur d'affaires – recevoir mon contrat » (2026-12-08).
//
// Appelé par l'action de la page publique `/apporteur/dossier/demande-contrat/<fiche>/<signature>`
// (POST seulement : la page GET n'écrit RIEN). Ce clic n'envoie AUCUN contrat et n'ouvre aucun
// dossier : il note la demande sur la fiche (`details.contratDemande = { le }`), lève UNE alerte
// console et UN e-mail d'alerte interne. Williams envoie ensuite le contrat depuis la console
// (Candidats apporteurs › Contrat à envoyer), par le circuit habituel.
//
// Réponses NEUTRES : signature invalide ou expirée, identifiant mal formé, fiche absente ou dans
// la corbeille rendent toutes `{ ok: false }` — la page ne dit jamais ce qui a échoué.
//   · dossier d'apporteur déjà ouvert  → `deja-en-route` (aucune trace, aucune alerte) ;
//   · demande déjà enregistrée         → `deja` (idempotent, aucune alerte de plus) ;
//   · sinon                            → `enregistree`.
//
// Pas de migration : la donnée vit dans le JSON `details` de la fiche (relu SOUS VERROU de ligne
// dans la transaction, pour que deux clics simultanés n'alertent qu'une fois). Aucune forme de job
// ni énumération modifiée (AGENTS.md : deux conteneurs).

import * as Sentry from "@sentry/nextjs";

import { prisma } from "@/lib/prisma";
import { alerteInterne } from "@/features/apporteurs-reseau/alerte-interne";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";

import { signatureDemandeValide } from "./jeton-demande-contrat";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Code de l'alerte console (déclaré au catalogue : `server/qualiopi/alertes/catalogue.ts`). */
export const CODE_ALERTE_CONTRAT_DEMANDE = "apporteur_contrat_demande";
export const TITRE_ALERTE_CONTRAT_DEMANDE = "Un candidat demande son contrat";
export const MESSAGE_ALERTE_CONTRAT_DEMANDE =
  "Contrat demandé par le bouton de l'e-mail « après l'échange ». Envoyez-le depuis Candidats apporteurs › Contrat à envoyer.";

export type ResultatDemandeContrat =
  { ok: false } | { ok: true; etat: "enregistree" | "deja" | "deja-en-route" };

const NEUTRE: ResultatDemandeContrat = { ok: false };

export async function enregistrerDemandeContrat(input: {
  submissionId: string;
  signature: string;
  /** Seulement pour les tests. */
  maintenant?: Date;
}): Promise<ResultatDemandeContrat> {
  const maintenant = input.maintenant ?? new Date();
  if (!UUID.test(input.submissionId)) return NEUTRE;
  const id = input.submissionId.toLowerCase();
  if (!signatureDemandeValide(id, input.signature, Math.floor(maintenant.getTime() / 1000))) {
    return NEUTRE;
  }

  const fiche = await prisma.submission.findUnique({
    where: { id },
    select: { id: true, deletedAt: true, details: true, contactEmailHash: true },
  });
  if (!fiche || fiche.deletedAt) return NEUTRE;

  // Le dossier d'apporteur existe déjà (par la fiche ou par l'adresse) : le contrat est en route.
  const dossier = await prisma.apporteurReseau.findFirst({
    where: {
      OR: [
        { submissionId: id },
        ...(fiche.contactEmailHash ? [{ emailHash: fiche.contactEmailHash }] : []),
      ],
    },
    select: { id: true },
  });
  if (dossier) return { ok: true, etat: "deja-en-route" };

  // Écriture sous verrou : relire `details`, `deja` s'il porte déjà la demande, sinon l'écrire.
  const etat = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "submissions" WHERE id = ${id}::uuid FOR UPDATE`;
    const ligne = await tx.submission.findUnique({
      where: { id },
      select: { details: true, deletedAt: true, archivedAt: true, status: true },
    });
    if (!ligne || ligne.deletedAt) return "absente" as const;
    const details = (ligne.details ?? {}) as Record<string, unknown>;
    const deja = details["contratDemande"];
    if (deja && typeof deja === "object") return "deja" as const;
    // Fiche rangée : la personne vient de se manifester, elle revient dans la liste (sinon « Contrat à
    // envoyer » annoncerait une personne que l'onglet ne montre pas).
    const rangee = !!ligne.archivedAt || ligne.status === "archived";
    await tx.submission.update({
      where: { id },
      data: {
        details: { ...details, contratDemande: { le: maintenant.toISOString() } },
        ...(rangee ? { status: "in_progress" as const, archivedAt: null } : {}),
      },
    });
    // Le journal ne porte AUCUNE donnée personnelle : l'identifiant de la fiche seulement.
    await tx.activityLog.create({
      data: {
        action: "apporteur.contrat_demande",
        targetType: "submission",
        targetId: id,
        changes: {
          canal: "bouton-email-apres-echange",
          ...(rangee ? { sortieDesArchives: true } : {}),
        },
      },
    });
    return "enregistree" as const;
  });
  if (etat === "absente") return NEUTRE;
  if (etat === "deja") return { ok: true, etat: "deja" };

  // Alertes : le clic est déjà enregistré, une panne ici ne le défait pas (jamais d'exception).
  try {
    const { creerOuDedup } = await import("@/server/qualiopi/alertes/alertes-service");
    await creerOuDedup({
      code: CODE_ALERTE_CONTRAT_DEMANDE,
      niveau: "important",
      titre: TITRE_ALERTE_CONTRAT_DEMANDE,
      message: MESSAGE_ALERTE_CONTRAT_DEMANDE,
      cibleType: "CandidatApporteur",
      cibleId: id,
    });
  } catch (err) {
    signalerErreurReseau("demande de contrat : alerte console", err);
  }
  try {
    await alerteInterne({
      jobId: `apporteur-contrat-demande-${id}`,
      code: CODE_ALERTE_CONTRAT_DEMANDE,
      titre: TITRE_ALERTE_CONTRAT_DEMANDE,
      message: MESSAGE_ALERTE_CONTRAT_DEMANDE,
      cibleType: "CandidatApporteur",
      cibleId: id,
      niveau: "important",
      chemin: `contacts/commercial/${id}`,
      maintenant,
    });
  } catch (err) {
    Sentry.captureException(err, { tags: { action: "demande-contrat", step: "alerte-interne" } });
  }
  return { ok: true, etat: "enregistree" };
}
