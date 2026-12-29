/**
 * Console V10 — historique des photos d'UN apporteur (lot 6-C1). Mêmes accès que la liste.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";

import { gardePhotos } from "../acces";
import { journaliserConsultation, lireHistoriqueApporteur, lireNoms } from "../lecture";
import { CartesPhotosDessin } from "../CartesPhotosDessin";
import { LignePhotoConsole } from "../LignePhotoConsole";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Historique des photos | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MESSAGES: Readonly<Record<string, string>> = {
  ok: "Photo retirée. Elle est mise à l'écart, rien n'est effacé.",
  echec:
    "Le retrait n'a pas été fait. Vérifiez l'état de la photo ci-dessous, puis réessayez. Si cela se répète, la fiche est peut-être verrouillée.",
  confirmation: "Cochez la confirmation pour retirer la photo.",
};

interface PageProps {
  params: Promise<{ adminPrefix: string; apporteurId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function Retours({ adminPrefix, apporteurId }: { adminPrefix: string; apporteurId: string }) {
  const base = `/fr/${adminPrefix}/apporteurs`;
  return (
    <p className="flex flex-wrap gap-4 text-[length:var(--text-admin-sm)]">
      <Link href={`${base}/photos`} className="inline-flex min-h-[44px] items-center underline">
        ← Toutes les photos
      </Link>
      <Link
        href={`${base}/${apporteurId}`}
        className="inline-flex min-h-[44px] items-center underline"
      >
        Fiche de l&apos;apporteur
      </Link>
    </p>
  );
}

export default async function HistoriquePhotosPage({ params, searchParams }: PageProps) {
  const { adminPrefix, apporteurId } = await params;
  const acces = await gardePhotos(adminPrefix);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!UUID.test(apporteurId)) notFound();
  const code = (await searchParams)["retrait"];
  const message = typeof code === "string" && Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : null;
  let vue: { nom: string; lignes: Awaited<ReturnType<typeof lireHistoriqueApporteur>> } | null;
  try {
    const nom = (await lireNoms([apporteurId])).get(apporteurId);
    if (nom === undefined) {
      vue = null;
    } else {
      vue = { nom, lignes: await lireHistoriqueApporteur(apporteurId) };
      await journaliserConsultation(acces.adminUserId, apporteurId);
    }
  } catch {
    return (
      <div className="flex flex-col gap-[var(--space-admin-5)]">
        <Retours adminPrefix={adminPrefix} apporteurId={apporteurId} />
        <AdminPageHeader title="Historique des photos" titreSurPlusieursLignes />
        <AdminCard as="section">
          <p role="alert">
            L&apos;historique des photos n&apos;a pas pu être lu. Rechargez la page.
          </p>
        </AdminCard>
      </div>
    );
  }
  if (vue === null) notFound();

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Retours adminPrefix={adminPrefix} apporteurId={apporteurId} />
      <AdminPageHeader
        title={`Historique des photos : ${vue.nom}`}
        description="La plus récente d'abord."
        titreSurPlusieursLignes
      />
      {message ? <p role={code === "ok" ? "status" : "alert"}>{message}</p> : null}
      {vue.lignes.length === 0 ? (
        <AdminCard as="section">
          <p>Aucune photo dans l&apos;historique.</p>
        </AdminCard>
      ) : consoleDessinActif() ? (
        <CartesPhotosDessin lignes={vue.lignes} adminPrefix={adminPrefix} avecNom={false} />
      ) : (
        vue.lignes.map((l) => (
          <LignePhotoConsole key={l.id} ligne={l} adminPrefix={adminPrefix} avecNom={false} />
        ))
      )}
    </div>
  );
}
