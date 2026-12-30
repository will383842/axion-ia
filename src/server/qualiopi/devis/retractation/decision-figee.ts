/**
 * Règles de délai des devis — la décision figée dans `DocumentGenere.metadata.retractation`.
 *
 * Module PUR. Lecture stricte : « absente » (pièce sans décision) et « illisible » sont deux états
 * distincts ; une décision illisible doit être traitée comme un refus, jamais comme « non ».
 */

import { z } from "zod";

import { deciderRetractation, LIEUX_SIGNATURE, type FaitsDecision } from "./decision";
import { VERSION_TEXTE_DROIT_DE_RENONCER } from "./textes";

const schema = z
  .strictObject({
    version: z.literal(1),
    lieu: z.enum(LIEUX_SIGNATURE),
    effectif: z.number().int().nonnegative().nullable(),
    effectifSource: z.enum(["saisie", "insee"]).nullable(),
    protege: z.boolean(),
    aConfirmer: z.boolean(),
    versionTexte: z.literal(VERSION_TEXTE_DROIT_DE_RENONCER).nullable(),
  })
  .refine((v) => {
    const d = deciderRetractation({
      lieu: v.lieu,
      effectif: v.effectif,
      source: v.effectifSource,
    });
    return (
      d.protege === v.protege &&
      d.aConfirmer === v.aConfirmer &&
      (v.versionTexte !== null) === v.protege
    );
  });

export type DecisionFigee = z.infer<typeof schema>;

export type LectureDecisionFigee =
  { etat: "absente" } | { etat: "illisible" } | { etat: "lue"; decision: DecisionFigee };

/** La décision à ranger dans la pièce au moment de son émission. */
export function figerDecision(faits: FaitsDecision): DecisionFigee {
  const d = deciderRetractation(faits);
  const n = faits.effectif;
  const effectif = n !== null && Number.isInteger(n) && n >= 0 ? n : null;
  return schema.parse({
    version: 1,
    lieu: d.lieu,
    effectif,
    effectifSource: effectif === null ? null : faits.source,
    protege: d.protege,
    aConfirmer: d.aConfirmer,
    versionTexte: d.protege ? VERSION_TEXTE_DROIT_DE_RENONCER : null,
  });
}

export function lireDecisionFigee(metadata: unknown): LectureDecisionFigee {
  if (metadata === null || metadata === undefined) return { etat: "absente" };
  if (typeof metadata !== "object" || Array.isArray(metadata)) return { etat: "illisible" };
  if (!("retractation" in metadata)) return { etat: "absente" };
  const r = schema.safeParse(metadata.retractation);
  return r.success ? { etat: "lue", decision: r.data } : { etat: "illisible" };
}
