// Section « Tunnels » — coquille commune et onglets.
//
//   Tunnels
//   ├── Vue d'ensemble     → les deux tunnels côte à côte
//   ├── Tunnel diagnostic & simulateur → de la pub au rapport : où l'on perd les gens
//   ├── Tunnel de vente     → du prospect au règlement
//   ├── Tunnel apporteurs   → de la publicité à l'apporteur actif, coût compris
//   └── Tunnel Tour France IA → du bouton « Participer » à la visio tenue
//
// Groupe distinct de « Boîte de réception » à dessein : celle-ci montre les
// gens qui ONT écrit, celui-ci montre ceux qu'on a PERDUS en route.
//
// Onglet actif dérivé du chemin via `headers()`, comme le hub Documents.

import type { Metadata } from "next";
import { headers } from "next/headers";
import { AdminPageShell } from "@/components/admin/ui";
import { AdminTabs, type AdminTabItem } from "@/components/admin/AdminTabs";
import { auth } from "@/auth";
import { peutOuvrirRubriqueApporteurs } from "@/server/auth/habilitations";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

interface LayoutProps {
  children: React.ReactNode;
  params: Promise<{ adminPrefix: string }>;
}

export default async function TunnelsLayout({
  children,
  params,
}: LayoutProps): Promise<React.ReactElement> {
  const { adminPrefix } = await params;
  const hdrs = await headers();
  const chemin = hdrs.get("x-invoke-path") ?? hdrs.get("x-pathname") ?? hdrs.get("referer") ?? "";

  const base = `/fr/${adminPrefix}/tunnels`;
  // Le rédacteur et le lecteur n'ouvrent pas « Tunnel apporteurs » : pas d'onglet vers un refus.
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  const avecApporteurs = peutOuvrirRubriqueApporteurs(session?.user?.role);

  // Ordre des tests : le plus spécifique d'abord. `/tunnels` étant un préfixe
  // des deux autres, le tester en premier rendrait les sous-onglets inactifs.
  let actif = "ensemble";
  if (chemin.includes("/tunnels/prospects")) actif = "prospects";
  else if (chemin.includes("/tunnels/vente")) actif = "vente";
  else if (chemin.includes("/tunnels/apporteurs")) actif = "apporteurs";
  else if (chemin.includes("/tunnels/tour")) actif = "tour";

  const onglets: AdminTabItem[] = [
    { id: "ensemble", label: "Vue d'ensemble", href: base },
    { id: "prospects", label: "Tunnel diagnostic & simulateur", href: `${base}/prospects` },
    { id: "vente", label: "Tunnel de vente", href: `${base}/vente` },
    ...(avecApporteurs
      ? [{ id: "apporteurs", label: "Tunnel apporteurs", href: `${base}/apporteurs` }]
      : []),
    { id: "tour", label: "Tunnel Tour France IA", href: `${base}/tour` },
  ];

  return (
    <AdminPageShell width="wide">
      <div className="mb-[var(--space-admin-6)]">
        <AdminTabs tabs={onglets} activeTabId={actif} ariaLabel="Tunnels" />
      </div>
      <div id="panneau-tunnels" role="tabpanel">
        {children}
      </div>
    </AdminPageShell>
  );
}
