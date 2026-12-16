// Page « Commandes » : la liste des commandes tapées dans Claude Code.
// Les données viennent d'UN seul fichier : src/content/commandes-console.ts.

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { CommandesV2 } from "./_v2/CommandesV2";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Commandes — Axion-IA.com",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
}

export default async function CommandesPage({ params }: PageProps) {
  const { adminPrefix } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);

  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Commandes"
        description="Ce que vous tapez dans Claude Code, et ce que chaque commande fait."
      />
      <CommandesV2 />
    </AdminPageShell>
  );
}
