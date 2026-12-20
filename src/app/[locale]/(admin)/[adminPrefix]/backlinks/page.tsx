// Page « Backlinks » : un simple lien vers la console locale du PC 1.
// Aucune donnée : la console tourne sur le PC 1, pas sur le serveur.

import type { Metadata } from "next";
import { AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Backlinks — Axion-IA.com",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
}

export default async function BacklinksPage({ params }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  }

  return (
    <AdminPageShell>
      <AdminPageHeader title="Backlinks" description="La console Backlinks du PC 1." />
      <p>
        <a href="http://localhost:4747" target="_blank" rel="noopener noreferrer">
          Ouvrir la console Backlinks
        </a>
      </p>
      <p>
        Marche seulement sur le PC 1, quand la console est lancée (double-clic sur « Ouvrir la
        console.cmd »).
      </p>
    </AdminPageShell>
  );
}
