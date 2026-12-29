/**
 * Console V10 — « Photos des apporteurs » : les plus récentes (lot 6-C1).
 * Éteint (réglage console V10 absent) : la page n'existe pas. Réservée aux administrateurs.
 */
import type { Metadata } from "next";
import Link from "next/link";

import { AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";

import { gardePhotos } from "./acces";
import { journaliserConsultation, lirePhotosRecentesConsole } from "./lecture";
import { CartesPhotosDessin } from "./CartesPhotosDessin";
import { LignePhotoConsole } from "./LignePhotoConsole";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Photos des apporteurs | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function PhotosApporteursPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePhotos(adminPrefix);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  const brut = Number((await searchParams)["page"]);
  const page = Number.isInteger(brut) && brut > 0 && brut <= 1000 ? brut : 1;
  const liste = `/fr/${adminPrefix}/apporteurs/photos`;
  let vue: Awaited<ReturnType<typeof lirePhotosRecentesConsole>> | null = null;
  try {
    vue = await lirePhotosRecentesConsole(page);
    await journaliserConsultation(acces.adminUserId, null);
  } catch {
    vue = null;
  }

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link
        href={`/fr/${adminPrefix}/apporteurs`}
        className="inline-flex min-h-[44px] items-center self-start text-[length:var(--text-admin-sm)] underline"
      >
        ← Apporteurs
      </Link>
      <AdminPageHeader
        title="Photos des apporteurs"
        description="Les photos les plus récentes d'abord. Une photo déposée avant l'historique se voit sur la fiche de l'apporteur."
        titreSurPlusieursLignes
      />
      {vue === null ? (
        <AdminCard as="section">
          <p role="alert">Les photos n&apos;ont pas pu être lues. Rechargez la page.</p>
        </AdminCard>
      ) : vue.lignes.length === 0 ? (
        <AdminCard as="section">
          <p>Aucune photo à afficher.</p>
        </AdminCard>
      ) : consoleDessinActif() ? (
        <CartesPhotosDessin lignes={vue.lignes} adminPrefix={adminPrefix} avecNom />
      ) : (
        vue.lignes.map((l) => (
          <LignePhotoConsole key={l.id} ligne={l} adminPrefix={adminPrefix} avecNom />
        ))
      )}
      {vue && (page > 1 || vue.suite) ? (
        <nav aria-label="Pages" className="flex gap-4">
          {page > 1 ? (
            <Link
              href={`${liste}?page=${page - 1}`}
              className="inline-flex min-h-[44px] items-center underline"
            >
              Plus récentes
            </Link>
          ) : null}
          {vue.suite ? (
            <Link
              href={`${liste}?page=${page + 1}`}
              className="inline-flex min-h-[44px] items-center underline"
            >
              Plus anciennes
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
