/**
 * La décision « maintenu » d'un examen d'appel (A10b), envoyée à l'apporteur APRÈS la clôture : envoi, trace, rejeu.
 *
 * - Envoi impossible (`indisponible`, ou l'émetteur a levé) : une ligne `demande.email_non_parti` qui porte la ligne du
 *   journal d'appel (`appelId`), et l'équipe est prévenue une fois (`tracerIssueEmission`). Jamais un texte ni une adresse.
 * - Rejeu (`rejouerDecisionsMaintenues`, passage des demandes) : seules ces traces sont reprises, pendant trois jours, en
 *   `DELAIS_REJEU_MS.length` essais espacés. L'essai est écrit AVANT l'envoi, dans une transaction Serializable qui prend
 *   le verrou de la demande : deux passages simultanés n'en font qu'un, et un processus qui meurt consomme un essai.
 * - Aucun doublon : `jobId` stable, puis journal et corbeille de validation relus avant chaque essai (`dejaPresent`, la
 *   règle du rattrapage). Un échec chez le worker d'e-mails compte comme « présent » : l'issue est incertaine. Lecture
 *   impossible = rien ne part.
 * - Interrupteur `equipe.e_mails_demande_appel` éteint : rien n'est lu, écrit ni envoyé. Les décisions prises pendant
 *   qu'il est éteint ne laissent pas de trace : l'allumer n'envoie donc aucun retard.
 * Sans `server-only` : tourne dans le worker.
 */
import { nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { verrouillerDemande } from "@/features/apporteurs-reseau/option-appel";
import {
  avecRelanceSerialisation,
  OPTIONS_SERIALIZABLE,
} from "@/features/apporteurs-reseau/serialisation";
import { NOM_APPEL_DECISION_DECLARATION } from "@/lib/email/templates/demande-appel-noms";
import { prisma } from "@/lib/prisma";

import { DECISION_MAINTENUE_MOTIF, DECISION_MAINTENUE_TEXTE } from "./decision-maintenue-pur";
import {
  emailsSuiviAllumes,
  emettreDecisionDeclaration,
  jobIdDecisionDeclaration,
} from "./emetteurs-appel";
import {
  ACTION_EMAIL_ABANDONNE,
  ACTION_EMAIL_RATTRAPE,
  dejaPresent,
} from "./rattrapage-emails-appel";
import { ACTION_EMAIL_NON_PARTI, tracerIssueEmission, type IssueEmission } from "./trace-emission";

const FENETRE_REJEU_MS = 3 * 86_400_000;
const LOT_REJEU = 500;
/** Attente avant chaque essai, depuis la trace ou l'essai précédent. Le nombre d'essais est la longueur de la liste. */
export const DELAIS_REJEU_MS: readonly number[] = [10 * 60_000, 60 * 60_000, 6 * 3_600_000];

async function emettre(ligneId: string): Promise<IssueEmission> {
  try {
    return await emettreDecisionDeclaration(
      ligneId,
      DECISION_MAINTENUE_TEXTE,
      DECISION_MAINTENUE_MOTIF,
    );
  } catch {
    return "echec";
  }
}

/** À la clôture « maintenir », après la transaction. Ne lève jamais : l'examen est écrit. */
export async function envoyerDecisionMaintenue(e: {
  demandeId: string;
  ligneId: string;
}): Promise<IssueEmission> {
  const issue = await emettre(e.ligneId);
  // « ignore » = interrupteur éteint, ou appel que l'apporteur n'a pas noté lui-même : il n'y avait rien à envoyer.
  if (issue !== "ignore") {
    await tracerIssueEmission({
      demandeId: e.demandeId,
      gabarit: NOM_APPEL_DECISION_DECLARATION,
      issue,
      appelId: e.ligneId,
    });
  }
  return issue;
}

interface TraceNonPartie {
  memberId: string | null;
  demandeId: string;
  ligneId: string;
  traceeAt: Date;
}

/** Ce que la trace dit, en `details` : les mêmes clés pour l'essai et pour la fin. */
const details = (t: TraceNonPartie) => ({
  demandeId: t.demandeId,
  gabarit: NOM_APPEL_DECISION_DECLARATION,
  appelId: t.ligneId,
});

const filtre = (action: string, ligneId: string) => ({
  action,
  AND: [
    { details: { path: ["gabarit"], equals: NOM_APPEL_DECISION_DECLARATION } },
    { details: { path: ["appelId"], equals: ligneId } },
  ],
});

/** Tout est relu sous verrou ; l'essai (ou l'abandon) est écrit ici, avant tout envoi. */
async function decider(t: TraceNonPartie, maintenant: Date): Promise<"rien" | "essai" | "abandon"> {
  return avecRelanceSerialisation(() =>
    prisma.$transaction(async (tx) => {
      await verrouillerDemande(tx, { demandeId: t.demandeId });
      const ligne = await tx.teamMemberDemandeAppel.findUnique({
        where: { id: t.ligneId },
        select: { controle: true, controleAt: true },
      });
      // Le message dit « nous maintenons » : la ligne doit toujours l'être.
      if (!ligne || ligne.controle !== "coherent" || ligne.controleAt === null) return "rien";
      const jobId = jobIdDecisionDeclaration(t.ligneId);
      if (await dejaPresent(tx, jobId, NOM_APPEL_DECISION_DECLARATION)) return "rien";
      const fins = await tx.teamMemberEvent.findMany({
        where: filtre(ACTION_EMAIL_ABANDONNE, t.ligneId),
        select: { id: true },
        take: 1,
      });
      if (fins.length > 0) return "rien";
      const essais = await tx.teamMemberEvent.findMany({
        where: filtre(ACTION_EMAIL_RATTRAPE, t.ligneId),
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      const depuis = essais[0]?.createdAt ?? t.traceeAt;
      const delai = DELAIS_REJEU_MS[essais.length] ?? DELAIS_REJEU_MS[0]!;
      if (maintenant.getTime() - depuis.getTime() < delai) return "rien";
      const abandon = essais.length >= DELAIS_REJEU_MS.length;
      await tx.teamMemberEvent.create({
        data: {
          memberId: t.memberId,
          action: abandon ? ACTION_EMAIL_ABANDONNE : ACTION_EMAIL_RATTRAPE,
          actor: "systeme",
          details: details(t),
        },
      });
      return abandon ? "abandon" : "essai";
    }, OPTIONS_SERIALIZABLE),
  );
}

export interface ResultatRejeuDecisions {
  /** Décisions remises en file. */
  rejouees: number;
  /** Décisions jamais parties après le dernier essai (chacune une seule fois, aussi rendue dans `echecs`). */
  abandons: number;
  /** Noms d'erreurs seulement. */
  echecs: Error[];
}

function neutre(e: unknown, etape: string): Error {
  const nom = nomErreurNeutre(e);
  const n = new Error(`[decision-maintenue] ${etape} ${nom}`);
  n.name = nom;
  return n;
}

/** Les décisions non parties de la fenêtre, une entrée par ligne du journal d'appel (la trace la plus récente). */
async function lireTraces(maintenant: Date): Promise<TraceNonPartie[]> {
  const lues = await prisma.teamMemberEvent.findMany({
    where: {
      action: ACTION_EMAIL_NON_PARTI,
      createdAt: { gte: new Date(maintenant.getTime() - FENETRE_REJEU_MS) },
      details: { path: ["gabarit"], equals: NOM_APPEL_DECISION_DECLARATION },
    },
    orderBy: { createdAt: "desc" },
    take: LOT_REJEU,
    select: { memberId: true, details: true, createdAt: true },
  });
  const parLigne = new Map<string, TraceNonPartie>();
  for (const l of lues) {
    const d = (l.details ?? {}) as { demandeId?: unknown; appelId?: unknown };
    if (typeof d.demandeId !== "string" || typeof d.appelId !== "string") continue;
    if (parLigne.has(d.appelId)) continue;
    parLigne.set(d.appelId, {
      memberId: l.memberId,
      demandeId: d.demandeId,
      ligneId: d.appelId,
      traceeAt: l.createdAt,
    });
  }
  return [...parLigne.values()];
}

/** Un passage. Une erreur sur une décision n'arrête pas les autres. */
export async function rejouerDecisionsMaintenues(
  maintenant: Date = new Date(),
): Promise<ResultatRejeuDecisions> {
  const res: ResultatRejeuDecisions = { rejouees: 0, abandons: 0, echecs: [] };
  if (!(await emailsSuiviAllumes())) return res;
  let traces: TraceNonPartie[];
  try {
    traces = await lireTraces(maintenant);
  } catch (e) {
    res.echecs.push(neutre(e, "rejeu non lu"));
    return res;
  }
  for (const t of traces) {
    try {
      const quoi = await decider(t, maintenant);
      if (quoi === "abandon") {
        const abandon = new Error("[decision-maintenue] e-mail non parti après le dernier essai");
        abandon.name = "EmailAppelNonParti";
        res.abandons += 1;
        res.echecs.push(abandon);
      }
      if (quoi !== "essai") continue;
      const issue = await emettre(t.ligneId);
      if (issue === "mis-en-file") res.rejouees += 1;
      else if (issue === "retenu") {
        // Opposition ou fiche retirée : un refus voulu, pas une panne. La reprise s'arrête sans rien signaler.
        await prisma.teamMemberEvent.create({
          data: {
            memberId: t.memberId,
            action: ACTION_EMAIL_ABANDONNE,
            actor: "systeme",
            details: { ...details(t), resultat: issue },
          },
        });
      }
    } catch (e) {
      res.echecs.push(neutre(e, "rejeu"));
    }
  }
  return res;
}
