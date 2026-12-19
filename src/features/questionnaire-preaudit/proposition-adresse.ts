/**
 * Parcours V8 — l'adresse d'un collaborateur que la fiche n'a PAS reprise d'office parce qu'elle est
 * un webmail ou d'un autre domaine que celui de la fiche : elle est PROPOSÉE à Will, qui la reprend
 * d'un clic dans la console (`actions-collaborateurs.ts`). Jamais reprise d'office.
 *
 * Lecture seule. L'adresse n'est stockée nulle part : elle est relue dans la réponse du dirigeant
 * (chiffrée), retrouvée par l'empreinte du code du collaborateur, ou à défaut par son nom.
 * Les autres motifs (dirigeant, destinataire, Calendly, opposition, générique) ne sont JAMAIS proposés.
 */

import { dechiffrerParole } from "@/lib/chiffrer-parole";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { empreinteCodeMembre } from "@/lib/security/empreinte-code-membre";
import { codeDirigeantPreauditValide } from "@/server/visio/questionnaire-en-ligne/jeton";
import type { Prisma } from "../../../prisma/generated/client";
import { champsObjectifsDe, equipeDeclaree } from "./completer-fiche";
import {
  chargerReferences,
  contexteAvecDirigeant,
  nomComplet,
  verdictAdresse,
} from "./contacts-equipe";
import { memeNom } from "./nom-personne";

export type TxProposition = Pick<
  Prisma.TransactionClient,
  | "clientContact"
  | "clientContactAdresse"
  | "emailOpposition"
  | "prospectionSuppressionEntry"
  | "questionnaireAvantAudit"
  | "questionnaireAvantAuditEnvoi"
  | "client"
>;

export interface PropositionAdresse {
  readonly contactId: string;
  readonly clientId: string;
  readonly email: string;
}

export async function trouverProposition(
  db: TxProposition,
  contactId: string,
): Promise<PropositionAdresse | null> {
  const contact = await db.clientContact.findUnique({
    where: { id: contactId },
    select: {
      id: true,
      clientId: true,
      nom: true,
      preauditQuestionnaireId: true,
      preauditMembreEmpreinte: true,
      // Toute adresse (même neutralisée) ferme la proposition : une personne effacée n'en reçoit pas.
      adresses: { select: { id: true } },
    },
  });
  if (contact === null || contact.preauditQuestionnaireId === null) return null;
  if (contact.adresses.length > 0) return null;
  const questionnaireId = contact.preauditQuestionnaireId;

  const q = await db.questionnaireAvantAudit.findUnique({
    where: { id: questionnaireId },
    select: {
      destinataireHash: true,
      rencontre: { select: { calendlyEvent: { select: { inviteeEmail: true } } } },
    },
  });
  if (q === null) return null;
  const envoi = await db.questionnaireAvantAuditEnvoi.findFirst({
    where: { questionnaireId, mode: "main", ecarteLe: null },
    orderBy: { recuLe: "desc" },
    select: { donnees: true },
  });
  if (envoi === null) return null;
  let json: string;
  try {
    json = dechiffrerParole(envoi.donnees);
  } catch {
    return null;
  }
  const equipe = equipeDeclaree(json, (m) => codeDirigeantPreauditValide(questionnaireId, m));
  const declaree =
    contact.preauditMembreEmpreinte !== null
      ? equipe.find(
          (p) => p.code !== null && empreinteCodeMembre(p.code) === contact.preauditMembreEmpreinte,
        )
      : equipe.find((p) => memeNom(nomComplet(p), contact.nom));
  if (declaree === undefined || declaree.email === null) return null;

  const fiche = await db.client.findUnique({
    where: { id: contact.clientId },
    select: { contactEmail: true },
  });
  const ctx = contexteAvecDirigeant({
    questionnaireId,
    emailsDuDirigeant: [champsObjectifsDe(json).personne?.email, fiche?.contactEmail].filter(
      (e): e is string => typeof e === "string" && e.trim() !== "",
    ),
    hashesExclus: [
      q.destinataireHash,
      hashEmailForLookup(q.rencontre?.calendlyEvent?.inviteeEmail ?? null),
    ].filter((h): h is string => typeof h === "string" && h !== ""),
  });
  const refs = await chargerReferences(db, contact.clientId, [declaree.email], ctx);
  const verdict = verdictAdresse(declaree.email, refs);
  if (verdict.statut !== "non_reprise" || !verdict.proposee) return null;
  return { contactId: contact.id, clientId: contact.clientId, email: declaree.email };
}
