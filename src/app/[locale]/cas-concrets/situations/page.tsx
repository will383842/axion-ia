import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";

/**
 * `/fr/cas-concrets/situations` seul : il n'y a pas de page de liste, l'adresse mène au hub (redirection permanente).
 * Réglages éteints, ou autre langue : 404 (on ne pose pas une redirection permanente vers un hub fermé).
 */
interface Props {
  params: Promise<{ locale: string }>;
}

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function SituationsPage({ params }: Props) {
  const { locale } = await params;
  if (locale !== "fr") notFound();
  const { situationsAllumees } = await import("@/lib/cas-concrets/situations-publication");
  if (!situationsAllumees()) notFound();
  permanentRedirect("/fr/cas-concrets");
}
