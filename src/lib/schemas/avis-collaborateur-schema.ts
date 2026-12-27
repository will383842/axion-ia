// Schéma de validation du formulaire d'avis COLLABORATEUR (`/avis/collaborateur/<id>/<jeton>`).
//
// - Uniquement sur invitation : pas de dépôt spontané, pas d'e-mail (celui de l'invitation), pas
//   d'entreprise (un collaborateur n'a pas de « client »).
// - `lastName` sert UNIQUEMENT à dériver l'initiale publique ; le nom complet n'est jamais gardé.
// - `firstName` est facultatif : repris de l'invitation quand elle le connaît.
// - Les noms de champs (`rating`, `comment`…) sont ceux du formulaire client : mêmes composants.

import { z } from "zod";
import {
  AVIS_COLLABORATEUR_COMMENT_MIN,
  AVIS_COLLABORATEUR_COMMENT_MAX,
} from "@/lib/forms/avis-collaborateur-limites";

export {
  AVIS_COLLABORATEUR_COMMENT_MIN,
  AVIS_COLLABORATEUR_COMMENT_MAX,
} from "@/lib/forms/avis-collaborateur-limites";

const optStr = (max: number) =>
  z.preprocess(
    (v) => (v === "" || v == null ? undefined : v),
    z.string().trim().max(max).optional(),
  );

export const avisCollaborateurSchema = z.object({
  firstName: optStr(80),
  lastName: z.string().trim().min(1).max(80),
  rating: z.coerce.number().int().min(1).max(5),
  title: optStr(160),
  comment: z
    .string()
    .trim()
    .min(AVIS_COLLABORATEUR_COMMENT_MIN)
    .max(AVIS_COLLABORATEUR_COMMENT_MAX),
  city: optStr(120),
});

export type AvisCollaborateurInput = z.infer<typeof avisCollaborateurSchema>;
