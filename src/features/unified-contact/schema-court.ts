import { z } from "zod";
import { telephoneEstLisible, FORMES_ACCEPTEES } from "@/lib/telephone";
import { UNIFIED_CONTACT_TYPES, unifiedContactBase } from "@/lib/schemas/unified-contact-schema";

/**
 * Forme du formulaire court de /contact (3 champs : nom, e-mail, message) : SERVEUR SEULEMENT.
 *
 * Même Server Action, mêmes colonnes, aucune migration. Écarts voulus par la page :
 * - le nom tient en UN champ (`nom`, comme la forme héritée) : il est rangé tel quel dans `contactName` ;
 * - l'objet de la demande n'est pas demandé (défaut : « autre ») ;
 * - le téléphone et l'entreprise sont facultatifs (le téléphone est vérifié s'il est donné) ;
 * - la ville n'est pas demandée.
 * L'e-mail, le message (20 caractères au moins) et le consentement restent exigés ; honeypot, limite de
 * fréquence et Turnstile sont traités AVANT, dans `traiter.ts`, pour toutes les formes.
 */
// `null` = champ absent du FormData (`formData.get` rend null) : traité comme absent.
const videEnIndefini = (v: unknown) =>
  v === null || (typeof v === "string" && v.trim() === "") ? undefined : v;

export const unifiedContactSchemaCourt = unifiedContactBase.extend({
  type: z.preprocess(videEnIndefini, z.enum(UNIFIED_CONTACT_TYPES).default("autre")),
  nom: z
    .string()
    .trim()
    .min(2, "Nom requis (2 caractères minimum).")
    .max(80, "Nom trop long.")
    .regex(/\p{L}/u, "Nom requis (2 caractères minimum)."),
  telephone: z.preprocess(
    videEnIndefini,
    z
      .string()
      .trim()
      .min(8, "Numéro trop court.")
      .max(30, "Téléphone trop long.")
      .refine(telephoneEstLisible, FORMES_ACCEPTEES)
      .optional(),
  ),
  ville: z.preprocess(videEnIndefini, z.string().trim().min(2).max(120).optional()),
});
