/**
 * Redirection 308 (permanente) — l'ancien écran « Statistiques & SEO » est devenu l'onglet
 * « Prospects » de l'écran « Visibilité » (audience) ; la vérification Google/Bing est dans
 * « Santé », IndexNow et les visites venues des IA dans « IA et Bing ».
 * `permanentRedirect` est appelée avant tout rendu (pas de Suspense devant).
 */

import { permanentRedirect } from "next/navigation";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
}

export default async function AnciennesStatistiquesPage({ params }: PageProps) {
  const { locale, adminPrefix } = await params;
  permanentRedirect(`/${locale}/${adminPrefix}/content-gen/pilotage?onglet=prospects`);
}
