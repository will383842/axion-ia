/**
 * Admin — retrait des orphelins des épingles (lot S-7). Essai par défaut.
 */
import type { Metadata } from "next";

import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";
import { retraitOrphelinsActif } from "@/server/epingles/config";
import { OrphelinsForm } from "./OrphelinsForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Banque d'images — orphelins des épingles | Axion-IA Admin",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
}

export default async function OrphelinsPage({ params }: PageProps) {
  const { locale, adminPrefix } = await params;
  const acces = await gardePage("ecriture", `/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }
  return <OrphelinsForm retraitActif={retraitOrphelinsActif()} />;
}
