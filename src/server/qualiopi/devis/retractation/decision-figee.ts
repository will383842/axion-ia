/**
 * Règles de délai des devis — la décision figée dans `DocumentGenere.metadata.retractation`.
 *
 * Module PUR. Lecture stricte : « absente » (pièce sans décision) et « illisible » sont deux états
 * distincts ; une décision illisible doit être traitée comme un refus, jamais comme « non ».
 */

import { z } from "zod";

import {
  deciderRetractation,
  LIEUX_SIGNATURE,
  type FaitsDecision,
  type LieuSignature,
} from "./decision";
import { VERSION_TEXTE_DROIT_DE_RENONCER } from "./textes";

/** Versions du texte qu'une décision rangée peut porter. On ajoute, on ne retire jamais. */
export const VERSIONS_TEXTE_CONNUES = ["1"] as const;

/**
 * Les règles de la version 1, figées, seuils 5 et 9 compris : elles relisent d'anciens faits et ne
 * suivent pas les règles du jour. Une règle qui change crée une version 2 à côté.
 */
function reglesVersion1(
  lieu: LieuSignature,
  effectif: number | null,
  source: "saisie" | "insee" | null,
): { protege: boolean; aConfirmer: boolean } {
  if (lieu === "a_distance") return { protege: false, aConfirmer: false };
  if (effectif === null) return { protege: true, aConfirmer: true };
  if (effectif <= 5) return { protege: true, aConfirmer: false };
  if (source === "insee" && effectif <= 9) return { protege: true, aConfirmer: true };
  return { protege: false, aConfirmer: false };
}

const schema = z
  .strictObject({
    version: z.literal(1),
    lieu: z.enum(LIEUX_SIGNATURE),
    effectif: z.number().int().nonnegative().nullable(),
    effectifSource: z.enum(["saisie", "insee"]).nullable(),
    protege: z.boolean(),
    aConfirmer: z.boolean(),
    versionTexte: z.enum(VERSIONS_TEXTE_CONNUES).nullable(),
  })
  .refine((v) => {
    const d = reglesVersion1(v.lieu, v.effectif, v.effectifSource);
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
