/**
 * Admin — « Page fondateur » : contenus fournis par Williams (parcours, citations, cas…).
 * Server Component, force-dynamic, noindex. Lecture et écriture : super_admin seulement.
 */
import type { Metadata } from "next";

import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { ReglageFondateur } from "@/components/admin/collaborateurs/ReglageFondateur";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Page fondateur | Axion-IA Admin",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string }>;
  searchParams: Promise<{ ok?: string; erreur?: string }>;
}

export default async function PageFondateurAdmin({ params, searchParams }: PageProps) {
  const { locale, adminPrefix } = await params;
  const login = `/${locale}/${adminPrefix}/login`;
  const acces = await gardeLectureEchanges(
    login,
    () => "La page fondateur est réservée au super administrateur.",
  );
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }
  if (acces.role !== "super_admin") {
    return (
      <AccesRefuse
        motif="La page fondateur est réservée au super administrateur."
        retourHref={`/${locale}/${adminPrefix}`}
      />
    );
  }
  const sp = await searchParams;
  const ici = `/${locale}/${adminPrefix}/collaborateurs/fondateur`;
  return (
    <AdminPageShell>
      <AdminPageHeader title="Page fondateur" />
      <ReglageFondateur
        peutEcrire
        retour={ici}
        erreur={sp.erreur}
        enregistre={sp.ok === "1"}
      />
    </AdminPageShell>
  );
}
