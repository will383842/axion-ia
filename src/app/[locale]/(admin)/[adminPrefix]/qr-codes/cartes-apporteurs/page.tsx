// Sous-onglet « Cartes de visite apporteurs » : les QR (/c/<code>) imprimés sur les cartes des apporteurs.
// Liste, apporteur, état (en ligne : mène à sa page ; accueil : mène à l'accueil) et bouton de désactivation.
import { QrCode } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { LIBELLE_ROLE } from "@/server/auth/garde-page";
import {
  peutAgirSurLesApporteurs,
  peutOuvrirRubriqueApporteurs,
} from "@/server/auth/habilitations";
import {
  AdminPageShell,
  AdminPageHeader,
  AdminTable,
  AdminEmptyState,
  AdminFormError,
} from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui/AdminTable";
import { basculerCarteApporteurAction } from "@/features/admin-qr-codes/actions";
import {
  listerCartesApporteurs,
  type LigneCarteApporteur,
} from "@/features/admin-qr-codes/cartes-apporteurs";
import { messageErreurQr } from "@/features/admin-qr-codes/erreurs";
import { qrCategoryByRoute } from "@/features/admin-qr-codes/categories";

import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { CartesDessin } from "./_dessin/CartesDessin";
import { imagesDesCartes } from "./_dessin/images";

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
  searchParams,
}: {
  params: Promise<{ locale: string; adminPrefix: string }>;
  searchParams?: Promise<{ erreur?: string | string[] }>;
}) {
  const { locale, adminPrefix } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);
  const role = (session.user as { role?: string }).role;
  // Même droit que la rubrique « Apporteurs d'affaires » : les noms y sont.
  if (!peutOuvrirRubriqueApporteurs(role)) {
    // Un rôle de la console sans accès à cet écran : un refus NOMMÉ, avec un titre lisible,
    // plutôt qu'une page sans titre. Tout autre rôle : 404.
    if (role === "editor" || role === "reader") {
      return (
        <AccesRefuse
          motif={`La rubrique « Apporteurs d'affaires » n'est pas ouverte à votre rôle (${LIBELLE_ROLE[role]}).`}
          retourHref={`/${locale}/${adminPrefix}`}
        />
      );
    }
    notFound();
  }
  const peutCouper = peutAgirSurLesApporteurs(role);
  // Le message d'erreur n'est lu qu'APRÈS le contrôle des droits : un compte sans droit ne voit que AccesRefuse.
  const erreur = messageErreurQr((await searchParams)?.erreur);
  const lignes = await listerCartesApporteurs();
  const dessin = consoleDessinActif();
  const images = dessin ? await imagesDesCartes(lignes) : {};

  return (
    <AdminPageShell>
      <AdminPageHeader title={CAT.label} description={CAT.description} />
      {erreur ? <AdminFormError message={erreur} className="mb-4" /> : null}
      {lignes.length === 0 ? (
        <AdminEmptyState
          icon={<QrCode size={28} aria-hidden="true" />}
          title="Aucune carte de visite générée"
          description="Un QR apparaît ici dès qu'un apporteur ouvre son onglet Supports."
        />
      ) : dessin ? (
        <CartesDessin images={images} lignes={lignes} peutCouper={peutCouper} />
      ) : (
        <AdminTable
          columns={COLONNES}
          rows={lignes}
          getRowId={(r) => r.code}
          {...(peutCouper
            ? {
                rowAction: (r: LigneCarteApporteur) => (
                  <form action={basculerCarteApporteurAction}>
                    <input type="hidden" name="code" value={r.code} />
                    <button type="submit" className="admin-link">
                      {r.desactive ? "Réactiver" : "Désactiver"}
                    </button>
                  </form>
                ),
              }
            : {})}
        />
      )}
    </AdminPageShell>
  );
}
