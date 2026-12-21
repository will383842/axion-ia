// Sous-onglet « Cartes de visite apporteurs » : les QR (/c/<code>) imprimés sur les cartes des apporteurs.
// Liste, apporteur, état (en ligne : mène à sa page ; accueil : mène à l'accueil) et bouton de désactivation.
import { QrCode } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { LIBELLE_ROLE } from "@/server/auth/garde-page";
import {
  AdminPageShell,
  AdminPageHeader,
  AdminTable,
  AdminEmptyState,
} from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui/AdminTable";
import { basculerCarteApporteurAction } from "@/features/admin-qr-codes/actions";
import {
  listerCartesApporteurs,
  type LigneCarteApporteur,
} from "@/features/admin-qr-codes/cartes-apporteurs";
import { qrCategoryByRoute } from "@/features/admin-qr-codes/categories";

export const dynamic = "force-dynamic";

const CAT = qrCategoryByRoute("cartes-apporteurs")!;

const COLONNES: ReadonlyArray<AdminTableColumn<LigneCarteApporteur>> = [
  {
    key: "apporteur",
    header: "Apporteur",
    cell: (r) => <span className="font-medium">{r.apporteur}</span>,
  },
  {
    key: "code",
    header: "Code du QR",
    hiddenBelow: "md",
    cell: (r) => (
      <span className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        {r.url.replace(/^https?:\/\//, "")}
      </span>
    ),
  },
  {
    key: "etat",
    header: "État",
    align: "center",
    cell: (r) =>
      r.desactive ? "Désactivé (accueil)" : r.etat === "en-ligne" ? "En ligne" : "Accueil",
  },
];

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; adminPrefix: string }>;
}) {
  const { locale, adminPrefix } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);
  const role = (session.user as { role?: string }).role;
  if (role !== "super_admin" && role !== "admin" && role !== "editor") {
    // Un rôle de la console sans accès à cet écran : un refus NOMMÉ, avec un titre lisible,
    // plutôt qu'une page sans titre. Les droits ne changent pas. Tout autre rôle : 404 comme avant.
    if (role === "responsable_qualite" || role === "secretaire" || role === "reader") {
      return (
        <AccesRefuse
          motif={`Les cartes de visite des apporteurs sont réservées aux administrateurs et aux rédacteurs ; votre rôle (${LIBELLE_ROLE[role]}) n'y a pas accès.`}
          retourHref={`/${locale}/${adminPrefix}`}
        />
      );
    }
    notFound();
  }
  const lignes = await listerCartesApporteurs();

  return (
    <AdminPageShell>
      <AdminPageHeader title={CAT.label} description={CAT.description} />
      {lignes.length === 0 ? (
        <AdminEmptyState
          icon={<QrCode size={28} aria-hidden="true" />}
          title="Aucune carte de visite générée"
          description="Un QR apparaît ici dès qu'un apporteur ouvre son onglet Supports."
        />
      ) : (
        <AdminTable
          columns={COLONNES}
          rows={lignes}
          getRowId={(r) => r.code}
          rowAction={(r) => (
            <form action={basculerCarteApporteurAction}>
              <input type="hidden" name="code" value={r.code} />
              <button type="submit" className="admin-link">
                {r.desactive ? "Réactiver" : "Désactiver"}
              </button>
            </form>
          )}
        />
      )}
    </AdminPageShell>
  );
}
