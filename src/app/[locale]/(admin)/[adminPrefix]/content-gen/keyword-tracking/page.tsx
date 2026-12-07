/**
 * Redirection 308 (permanente) vers l'onglet « Google » de l'écran « Visibilité ».
 * L'ancien tableau des positions n'était jamais alimenté (synchronisation non câblée) : les positions
 * réelles sont dans l'onglet « Google ». Le composant `_v2/KeywordTrackingV2` n'est plus monté
 * (retrait prévu au lot C9).
 */

import { permanentRedirect } from "next/navigation";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
}

export default async function KeywordTrackingPage({ params }: PageProps) {
  const { locale, adminPrefix } = await params;
  permanentRedirect(`/${locale}/${adminPrefix}/content-gen/pilotage?onglet=google`);
}
