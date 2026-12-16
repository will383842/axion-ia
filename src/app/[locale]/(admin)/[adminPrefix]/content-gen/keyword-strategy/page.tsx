/**
 * Redirection 308 (permanente) vers l'onglet « Google » de l'écran « Visibilité ».
 * Historique : cette page avait déjà été fusionnée dans `/keyword-tracking` (DECISION-IA §5-E,
 * 2026-06-16) ; les deux mènent désormais au même endroit, en un seul saut.
 */

import { permanentRedirect } from "next/navigation";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
}

export default async function KeywordStrategyPage({ params }: PageProps) {
  const { locale, adminPrefix } = await params;
  permanentRedirect(`/${locale}/${adminPrefix}/content-gen/pilotage?onglet=google`);
}
