// Page « Présence du jour » : un simple lien vers la page locale du PC 1.
// Aucune donnée : la page tourne sur le PC 1, pas sur le serveur.

import type { Metadata } from "next";
import { AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Présence du jour — Axion-IA.com",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
}

export default async function PresencePage({ params }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  }

  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Présence du jour"
        description="Vos réponses à valider et où elles sont publiées."
      />
      <p>
        <a href="http://localhost:4748" target="_blank" rel="noopener noreferrer">
          Ouvrir Présence du jour
        </a>
      </p>
      <p>
        Marche seulement sur le PC 1. Si la page ne s’ouvre pas, double-cliquez d’abord sur l’icône
        « Présence du jour » du bureau.
      </p>
    </AdminPageShell>
  );
}
