/**
 * Lot L8-5 — les e-mails d'une décision d'indemnité qui NE SONT PAS PARTIS : texte
 * pas encore validé, ou panne d'envoi. L'écran « Missions » les remet en file.
 *
 *   - « promesse » : l'e-mail à retenir (étape 4 ou 5), remis en validation ;
 *   - « sans-indemnite » : la variante d'une mission « aucune indemnité due ».
 *
 * Jamais deux fois : la recherche d'une trace (corbeille, journal) et l'envoi se
 * font sous le verrou du formateur.
 */

import { prisma } from "@/lib/prisma";
import {
  DELAIS_TRANSACTION_SOUS_VERROU_REMUNERATION,
  prendreVerrousRemuneration,
} from "@/server/qualiopi/remuneration/verrou-remuneration";

import { envoyer, type EnvoiFormateur, type ResultatEnvoiFormateur } from "../envois";
import {
  MOTIF_AUCUNE_INDEMNITE,
  MOTIF_FERMETURE,
  MOTIF_INDEMNITE_A_DECIDER,
  MOTIF_INDEMNITE_A_LA_MAIN,
  causeFermeture,
} from "../moteur-mission";
import { emailDeFermeture, type CauseAvecEmail } from "./email-fermeture";

const GABARITS = ["formateur-mission-retiree", "formateur-formation-annulee"] as const;

/** Étape retenue (indemnité annoncée) → la même situation sans indemnité. */
const SANS_PROMESSE: Readonly<Record<number, number>> = { 4: 2, 5: 3 };

/** Au-delà, l'e-mail n'a plus de sens et les traces ont pu être purgées. */
const FENETRE_MS = 90 * 24 * 3_600_000;

export type EnvoiUneFois = ResultatEnvoiFormateur | "deja_parti";

type Lecteur = Pick<typeof prisma, "emailOutbox" | "emailLog">;

/** Une trace existe : garé (quel que soit son sort) ou enfilé sans échec. */
async function dejaParti(db: Lecteur, jobId: string): Promise<boolean> {
  const gare = await db.emailOutbox.findFirst({ where: { jobId }, select: { id: true } });
  if (gare !== null) return true;
  const journal = await db.emailLog.findFirst({
    where: { jobId, status: { notIn: ["failed", "cancelled"] } },
    select: { id: true },
  });
  return journal !== null;
}

export async function envoyerUneSeuleFois(
  trainerId: string,
  e: EnvoiFormateur & { jobId: string },
): Promise<EnvoiUneFois> {
  return prisma.$transaction(async (tx) => {
    await prendreVerrousRemuneration(tx, { periodes: [], trainerIds: [trainerId] });
    if (await dejaParti(tx, e.jobId)) return "deja_parti";
    return envoyer(e);
  }, DELAIS_TRANSACTION_SOUS_VERROU_REMUNERATION);
}

const SELECT = {
  id: true,
  trainerId: true,
  sessionId: true,
  statut: true,
  lettreMissionId: true,
  lettreBlocageMotif: true,
  lettreBlocageNotifieAt: true,
  lettreMission: { select: { annuleeAt: true, annuleeMotif: true } },
  trainer: { select: { email: true, prenom: true, nom: true } },
  session: {
    select: {
      numero: true,
      titreSession: true,
      statut: true,
      dateDebut: true,
      formateurPrincipalId: true,
      jours: { select: { date: true } },
    },
  },
} as const;

type Mission = NonNullable<
  Awaited<
    ReturnType<
      typeof prisma.missionFormateur.findUnique<{ where: { id: string }; select: typeof SELECT }>
    >
  >
>;

/** La cause de l'e-mail que le moteur devait retenir, ou `null` s'il n'en devait aucun. */
function causeDeLaPromesse(m: Mission): CauseAvecEmail | null {
  if (m.lettreMissionId !== null) {
    // Seule une lettre annulée PAR LE MOTEUR appelait un e-mail.
    const motif = m.lettreMission?.annuleeMotif;
    if (motif === MOTIF_FERMETURE.session_annulee) return "session_annulee";
    if (motif === MOTIF_FERMETURE.changement_formateur) return "changement_formateur";
    return null;
  }
  const commencee =
    m.lettreBlocageNotifieAt !== null &&
    m.session.dateDebut.getTime() <= m.lettreBlocageNotifieAt.getTime();
  if (commencee) return null;
  const cause =
    m.statut === "retiree" && m.session.statut !== "annulee"
      ? "changement_formateur"
      : causeFermeture({
          sessionStatut: m.session.statut,
          affecte: m.statut !== "retiree" && m.session.formateurPrincipalId === m.trainerId,
        });
  return cause === "session_reportee" ? null : cause;
}

/** L'e-mail manquant d'une mission, prêt à remettre, ou `null` s'il n'en manque aucun. */
async function emailManquant(m: Mission): Promise<{
  sorte: "promesse" | "sans-indemnite";
  envoi: EnvoiFormateur & { jobId: string };
} | null> {
  const commun = {
    destinataire: m.trainer.email,
    entityType: "Trainer" as const,
    entityId: m.trainerId,
  };
  if (m.lettreBlocageMotif === MOTIF_AUCUNE_INDEMNITE) {
    const refuses = await prisma.emailOutbox.findMany({
      where: { jobId: { in: GABARITS.map((g) => `${g}-${m.id}`) }, statut: "refuse" },
      select: { template: true, payload: true },
    });
    for (const r of refuses) {
      const payload = (r.payload ?? {}) as Record<string, unknown>;
      const etape = SANS_PROMESSE[payload.etape as number];
      const gabarit = GABARITS.find((g) => g === r.template);
      if (etape === undefined || gabarit === undefined) continue;
      const jobId = `${gabarit}-${m.id}-sans-indemnite`;
      if (await dejaParti(prisma, jobId)) return null;
      return {
        sorte: "sans-indemnite",
        envoi: { ...commun, gabarit, jobId, payload: { ...payload, etape } },
      };
    }
    return null;
  }
  if (
    m.lettreBlocageMotif !== MOTIF_INDEMNITE_A_DECIDER &&
    m.lettreBlocageMotif !== MOTIF_INDEMNITE_A_LA_MAIN
  ) {
    return null;
  }
  const cause = causeDeLaPromesse(m);
  if (cause === null) return null;
  for (const g of GABARITS) {
    if (await dejaParti(prisma, `${g}-${m.id}`)) return null;
  }
  const { gabarit, payload } = emailDeFermeture(m, cause, m.lettreMissionId === null ? 5 : 4);
  return {
    sorte: "promesse",
    envoi: { ...commun, gabarit, payload, jobId: `${gabarit}-${m.id}`, exigerValidation: true },
  };
}

export interface EmailARemettre {
  readonly missionId: string;
  readonly sorte: "promesse" | "sans-indemnite";
  readonly numero: string;
  readonly intitule: string;
  readonly formateur: string;
}

/** Une erreur de base remonte : l'écran la dit. */
export async function lireEmailsARemettre(
  maintenant: Date,
): Promise<ReadonlyArray<EmailARemettre>> {
  const ms = await prisma.missionFormateur.findMany({
    where: {
      lettreBlocageMotif: {
        in: [MOTIF_INDEMNITE_A_DECIDER, MOTIF_INDEMNITE_A_LA_MAIN, MOTIF_AUCUNE_INDEMNITE],
      },
      lettreBlocageNotifieAt: { gte: new Date(maintenant.getTime() - FENETRE_MS) },
    },
    orderBy: { lettreBlocageNotifieAt: "desc" },
    select: SELECT,
  });
  const liste: EmailARemettre[] = [];
  for (const m of ms) {
    const manquant = await emailManquant(m);
    if (manquant === null) continue;
    liste.push({
      missionId: m.id,
      sorte: manquant.sorte,
      numero: m.session.numero,
      intitule: m.session.titreSession,
      formateur: `${m.trainer.prenom} ${m.trainer.nom}`.trim(),
    });
  }
  return liste;
}

export async function remettreEmailIndemnite(
  missionId: string,
): Promise<{ sorte: "promesse" | "sans-indemnite" | null; envoi: EnvoiUneFois | "rien" }> {
  const m = await prisma.missionFormateur.findUnique({ where: { id: missionId }, select: SELECT });
  const manquant = m === null ? null : await emailManquant(m);
  if (m === null || manquant === null) return { sorte: null, envoi: "rien" };
  return {
    sorte: manquant.sorte,
    envoi: await envoyerUneSeuleFois(m.trainerId, manquant.envoi),
  };
}
