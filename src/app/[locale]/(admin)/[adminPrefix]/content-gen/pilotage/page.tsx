/**
 * Console — « Pilotage SEO & IA » (P8). Lecture seule, sauf les onglets « Propositions » et « En mesure » (actions réservées aux admins).
 * Server Component, force-dynamic, noindex. Éteint sauf `CONTENT_PILOTAGE_SEO=true`.
 */

import type { Metadata } from "next";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import {
  chargerAujourdhui,
  chargerDecisionsSeo,
  chargerMajArticlesAValider,
  chargerIndexationSeo,
  chargerPilotageSeo,
  chargerSitemapsSeo,
} from "@/server/actions/content-gen/pilotage";
import { gardePage } from "@/server/auth/garde-page";
import { ONGLETS, PilotageV2 } from "./_v2/PilotageV2";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Pilotage SEO & IA | Axion-IA Admin",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
  searchParams: Promise<{ onglet?: string; type?: string; resultat?: string }>;
}

export default async function PilotageSeoPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const sp = await searchParams;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}/content-gen`} />;
  }
  // La garde d'écran ouvre aussi à d'autres rôles d'écriture : l'action, elle, est réservée à
  // super_admin, admin et editor. On refuse proprement au lieu de laisser planter la page.
  if (!["super_admin", "admin", "editor"].includes(acces.role)) {
    return (
      <AccesRefuse
        motif="Cet écran est réservé aux administrateurs et aux éditeurs."
        retourHref={`/fr/${adminPrefix}/content-gen`}
      />
    );
  }
  const modele = await chargerPilotageSeo({ type: sp.onglet === "pages" ? sp.type : undefined });
  const decisions =
    sp.onglet === "propositions" || sp.onglet === "en_mesure" ? await chargerDecisionsSeo() : null;
  const majArticles = sp.onglet === "propositions" ? await chargerMajArticlesAValider() : null;
  const indexation = sp.onglet === "indexation" ? await chargerIndexationSeo() : null;
  const sitemaps = sp.onglet === "sante" ? await chargerSitemapsSeo() : null;
  // Onglet absent ou inconnu : l'écran retombe sur « Aujourd'hui » (même règle que PilotageV2).
  const surAujourdhui = !ONGLETS.some((o) => o.cle === sp.onglet) || sp.onglet === "aujourdhui";
  const aujourdhui =
    surAujourdhui && modele.etat === "actif"
      ? await chargerAujourdhui(modele.source).catch(() => null)
      : null;
  return (
    <PilotageV2
      modele={modele}
      aujourdhui={aujourdhui}
      indexation={indexation}
      sitemaps={sitemaps}
      decisions={decisions}
      majArticles={majArticles}
      resultat={sp.resultat}
      adminPrefix={adminPrefix}
      onglet={sp.onglet}
      type={sp.type}
    />
  );
}
