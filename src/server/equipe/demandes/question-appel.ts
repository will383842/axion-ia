/**
 * A10a : le super administrateur pose une question à l'apporteur sur un appel qu'il a noté, pas encore tranché.
 *
 * Mêmes gardes que l'examen (`examen-appel.ts`) : session, rôle ET statut relus en base, `equipe.console_appels` ; puis
 * `equipe.e_mails_demande_appel`. L'un des deux éteint : rien n'est écrit, rien ne part.
 *
 * UNE question par ligne du journal. La place est réservée EN BASE (trace `demande.appel_question`, issue « en-cours »),
 * sous le verrou de la demande, AVANT l'envoi : un double clic trouve la trace et s'arrête. L'envoi vient après la
 * transaction, puis son issue est notée sur la même trace. Non parti : un nouvel essai est permis. Issue jamais notée
 * (processus coupé) : permis après deux minutes ; le journal des e-mails, la corbeille de validation et le `jobId`
 * stable de l'émetteur écartent alors le doublon.
 *
 * La trace porte des identifiants et un code, jamais la question.
 */
import { z } from "zod";

import {
  accesExamen,
  enRefusExamen,
  lireLigneExamen,
  RefusExamen,
  sousVerrousExamen,
  type DepsExamen,
} from "./examen-appel";
import { declarationTranchee } from "./declaration-tranchee";
import type { ResultatEmission } from "./emetteurs-appel";
import { QUESTION_MAX, QUESTION_MIN } from "./examen-appel-delai";

export const ACTION_QUESTION_APPEL = "demande.appel_question";
const EN_COURS = "en-cours";
const DELAI_EN_COURS_MS = 2 * 60_000;

const MESSAGES = {
  acces_refuse: "Accès réservé au super administrateur.",
  interrupteur_eteint: "Les questions sur un appel ne sont pas ouvertes pour le moment.",
  saisie_invalide: "La question n'est pas partie. Vérifiez les champs du formulaire.",
  question_courte: `La question doit faire au moins ${QUESTION_MIN} caractères.`,
  introuvable: "Cet appel est introuvable, ou n'a pas été noté par un apporteur.",
  deja_clos: "Cet appel est déjà tranché : aucune question ne part.",
  deja_posee: "Une question a déjà été envoyée sur cet appel.",
  conflit:
    "Le journal a changé pendant votre saisie. Rien n'est parti : relisez-le, votre texte est gardé.",
  non_partie: "La question n'est pas partie. Votre texte est gardé : réessayez plus tard.",
  erreur: "La question n'est pas partie. Votre texte est gardé : réessayez.",
} as const;
type CodeRefusQuestion = keyof typeof MESSAGES;

export type ResultatQuestion =
  | { ok: true; message: string }
  | {
      ok: false;
      code: CodeRefusQuestion;
      message: string;
      /** Refus « conflit » : la vraie dernière ligne du journal (vide = aucune). */
      derniereLigneId?: string | null;
    };

interface TraceQuestion {
  id: string;
  createdAt: Date;
  details: unknown;
}
/** Les traces, dans la transaction puis hors d'elle (issue de l'envoi). */
interface TxQuestion {
  teamMember: { findUnique(a: Record<string, unknown>): Promise<{ id: string } | null> };
  teamMemberEvent: {
    findFirst(a: Record<string, unknown>): Promise<TraceQuestion | null>;
    create(a: Record<string, unknown>): Promise<{ id: string }>;
  };
}

export interface DepsQuestion extends Pick<
  DepsExamen,
  "session" | "interrupteur" | "db" | "maintenant"
> {
  readonly emailsAllumes: () => Promise<boolean>;
  /** Déjà au journal des e-mails ou en corbeille de validation. `null` : on ne sait pas, rien ne part. */
  readonly dejaPartie: (ligneId: string) => Promise<boolean | null>;
  readonly emettre: (ligneId: string, question: string) => Promise<ResultatEmission>;
  readonly noterIssue: (traceId: string, details: Record<string, string>) => Promise<unknown>;
}

const uuid = z.string().uuid();
const schema = z
  .object({
    demandeId: uuid,
    ligneId: uuid,
    derniereLigneId: uuid.nullable(),
    question: z.string().nullable(),
  })
  .strict();

const refus = (code: CodeRefusQuestion, derniereLigneId?: string | null): ResultatQuestion => ({
  ok: false,
  code,
  message: MESSAGES[code],
  ...(derniereLigneId === undefined ? {} : { derniereLigneId }),
});

/** Un refus des gardes de l'examen, dit avec les mots de la question. */
function traduire(r: ReturnType<typeof enRefusExamen>): ResultatQuestion {
  if (r.ok) return refus("erreur");
  return refus(r.code in MESSAGES ? (r.code as CodeRefusQuestion) : "erreur", r.derniereLigneId);
}

/** La dernière trace de cette ligne interdit-elle un nouvel envoi ? */
function occupee(t: TraceQuestion | null, maintenant: Date): boolean {
  const issue = (t?.details as { issue?: unknown } | null | undefined)?.issue;
  if (!t) return false;
  if (issue === EN_COURS) return maintenant.getTime() - t.createdAt.getTime() < DELAI_EN_COURS_MS;
  return issue === "mis-en-file" || issue === "deja";
}

export async function poserQuestion(brut: unknown, d: DepsQuestion): Promise<ResultatQuestion> {
  const a = await accesExamen(d);
  if ("r" in a) return traduire(a.r);
  if (!(await d.emailsAllumes().catch(() => false))) return refus("interrupteur_eteint");

  const p = schema.safeParse(brut);
  if (!p.success) return refus("saisie_invalide");
  const e = p.data;
  const question = (e.question ?? "").replace(/\r\n?/g, "\n").trim();
  if (question.replace(/\s+/g, " ").length < QUESTION_MIN) return refus("question_courte");
  if (question.length > QUESTION_MAX) return refus("saisie_invalide");

  const details = { demandeId: e.demandeId, ligneId: e.ligneId };
  let traceId: string | null;
  try {
    const partie = await d.dejaPartie(e.ligneId);
    if (partie === null) return refus("erreur");
    if (partie) return refus("deja_posee");
    traceId = await sousVerrousExamen(d, e.demandeId, async (brute, dem) => {
      const tx = brute as unknown as TxQuestion;
      const maintenant = d.maintenant(); // lue ICI : une relance relit l'heure
      const ligne = await lireLigneExamen(brute, e);
      if (ligne.auteur !== "apporteur") throw new RefusExamen("introuvable");
      if (declarationTranchee(ligne)) throw new RefusExamen("deja_clos");
      const derniere = await tx.teamMemberEvent.findFirst({
        where: {
          action: ACTION_QUESTION_APPEL,
          details: { path: ["ligneId"], equals: e.ligneId },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, createdAt: true, details: true },
      });
      if (occupee(derniere, maintenant)) return null;
      // Fiche retirée depuis la demande : la trace est gardée sans rattachement.
      const fiche = await tx.teamMember.findUnique({
        where: { id: dem.memberId },
        select: { id: true },
      });
      const trace = await tx.teamMemberEvent.create({
        data: {
          memberId: fiche ? dem.memberId : null,
          action: ACTION_QUESTION_APPEL,
          actor: a.s.userId,
          details: { ...details, issue: EN_COURS },
        },
      });
      return trace.id;
    });
  } catch (err) {
    return traduire(enRefusExamen(err));
  }
  if (traceId === null) return refus("deja_posee");

  let issue: ResultatEmission;
  try {
    issue = await d.emettre(e.ligneId, question);
  } catch {
    issue = "indisponible";
  }
  try {
    await d.noterIssue(traceId, { ...details, issue });
  } catch {
    // La trace reste « en-cours » : elle bloque un court moment, puis `dejaPartie` et le `jobId` prennent le relais.
  }
  if (issue === "deja") return refus("deja_posee");
  if (issue !== "mis-en-file") return refus("non_partie");
  return { ok: true, message: "Question envoyée à l'apporteur." };
}
