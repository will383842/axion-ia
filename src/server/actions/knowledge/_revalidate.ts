/**
 * Knowledge Base — helpers de revalidation de cache Next.js.
 *
 * V1 (KB-3) : revalide les pages admin + pages publiques alimentées par la KB.
 * Étendu en KB-6 (routes publiques branchées sur backend unifié).
 *
 * 🔴 2026-08-19 — retrait de `"use server"` : purger le cache ISR de tout le hub
 * KB n'a aucune raison d'être joignable par un client anonyme (invalidation
 * répétée = coût de rendu à la demande). Ces helpers ne sont appelés que par les
 * Server Actions KB, gardées, et aucun composant client ne les importe. Défense
 * en profondeur, même geste que `ingest.ts` (P0-S1-1).
 */

import { revalidatePath } from "next/cache";
import type { KbType } from "../../../../prisma/generated/client";
import { KB_PUBLIC_ROUTES } from "@/content/knowledge/routes";

/**
 * Revalide les routes admin KB (liste + détail).
 * `async` conservé (contrat d'appel des Server Actions appelantes) — ce n'est
 * plus une contrainte Next depuis le retrait de la directive.
 */
export async function revalidateAdminKbRoutes(entryId?: string): Promise<void> {
  revalidatePath("/fr/[adminPrefix]/connaissances", "page");
  if (entryId) {
    revalidatePath(`/fr/[adminPrefix]/connaissances/${entryId}`, "page");
  }
}

/**
 * Revalide les routes publiques préservées + hub `/ressources/` selon le type, et
 * la page de LA fiche pour chaque adresse transmise (sinon elle reste servie par
 * le cache ISR jusqu'à 1 h après un retrait ou un changement).
 * `async` conservé (contrat d'appel des Server Actions appelantes) — ce n'est
 * plus une contrainte Next depuis le retrait de la directive.
 */
export async function revalidatePublicKbRoutes(
  type: KbType,
  translations: ReadonlyArray<{ readonly locale: string; readonly slug: string }> = [],
): Promise<void> {
  const route = KB_PUBLIC_ROUTES[type];
  if (route) {
    revalidatePath(`/fr${route.fr}`);
    revalidatePath(`/en${route.en}`);
  }
  for (const { locale, slug } of translations) {
    if (locale !== "fr" && locale !== "en") continue;
    if (route) revalidatePath(`/${locale}${route[locale]}/${slug}`);
    // `/connaissances/[slug]` sert TOUTE fiche publique, quel que soit son type.
    if (locale === "fr") revalidatePath(`/fr/connaissances/${slug}`);
  }
  // Hub connaissances (pages réelles servant les types factory — décision
  // « public assumé » 2026-08-11) + hub agrégateur /ressources (KB-8).
  revalidatePath("/fr/connaissances");
  revalidatePath("/fr/ressources");
  revalidatePath("/en/resources");
}
