/**
 * Les deux liens de la fiche Google OFFICIELLE d'Axion-IA.com (GOOGLE-BUSINESS-AUDIT § 3.2 et § 6) : la seule fiche
 * Google du réseau, aucune fiche au nom d'un collaborateur. Ils viennent de l'environnement
 * (`GOOGLE_FICHE_OFFICIELLE_URL`, `GOOGLE_FICHE_AVIS_URL`), vides par défaut : aucun lien n'est jamais inventé.
 * La carte Google du kit n'apparaît que si l'interrupteur `equipe.kit_google_fiche_officielle` est allumé ET le lien
 * de la fiche rempli (`src/features/apporteurs-reseau/supports/reseaux/google-fiche.ts`).
 */
import { env } from "@/env";

/** Lien public de la fiche « Axion-IA.com » (Maps). Chaîne vide si non renseigné. */
export function lienFicheOfficielle(): string {
  return (env.GOOGLE_FICHE_OFFICIELLE_URL ?? "").trim();
}

/** Lien de demande d'avis de la fiche, à transmettre APRÈS une mission réalisée. Chaîne vide si non renseigné. */
export function lienAvisOfficiel(): string {
  return (env.GOOGLE_FICHE_AVIS_URL ?? "").trim();
}
