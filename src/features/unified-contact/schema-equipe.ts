import { z } from "zod";
import { telephoneEstLisible, FORMES_ACCEPTEES } from "@/lib/telephone";
import { UNIFIED_CONTACT_TYPES, unifiedContactSchema } from "@/lib/schemas/unified-contact-schema";

/**
 * Forme du formulaire « Écrire à <Prénom> » : SERVEUR SEULEMENT.
 *
 * Même schéma que le formulaire du site, avec trois écarts voulus par la page :
 * l'entreprise est obligatoire, le téléphone est facultatif (valide s'il est donné),
 * la ville et l'objet de la demande ne sont pas demandés (objet par défaut : « autre »).
 * Aucune colonne ni migration : ces champs sont déjà nuls en base.
 */
// `null` = champ absent du FormData (`formData.get` rend null) : traité comme absent.
const videEnIndefini = (v: unknown) =>
  v === null || (typeof v === "string" && v.trim() === "") ? undefined : v;

export const unifiedContactSchemaEquipe = unifiedContactSchema.extend({
  type: z.preprocess(videEnIndefini, z.enum(UNIFIED_CONTACT_TYPES).default("autre")),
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
  companyName: z.string().trim().min(2, "Entreprise requise.").max(255),
});
