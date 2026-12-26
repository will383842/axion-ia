/**
 * Console V10 — historique des photos d'UN apporteur (lot 6-C1). Mêmes accès que la liste.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";

import { gardePhotos } from "../acces";
import { journaliserConsultation, lireHistoriqueApporteur, lireNoms } from "../lecture";
import { LignePhotoConsole } from "../LignePhotoConsole";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Historique des photos | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MESSAGES: Readonly<Record<string, string>> = {
  ok: "Photo retirée. Elle est mise à l'écart, rien n'est effacé.",
  echec: "Le retrait n'a pas été fait : photo introuvable, déjà retirée ou fiche verrouillée.",
  confirmation: "Cochez la confirmation pour retirer la photo.",
};

interface PageProps {
  params: Promise<{ adminPrefix: string; apporteurId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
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
      <p role="alert">L&apos;historique des photos n&apos;a pas pu être lu. Rechargez la page.</p>
    );
  }
  if (vue === null) notFound();
  const base = `/fr/${adminPrefix}/apporteurs`;

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <p className="flex flex-wrap gap-4 text-[length:var(--text-admin-sm)]">
        <Link href={`${base}/photos`} className="underline">
          ← Toutes les photos
        </Link>
        <Link href={`${base}/${apporteurId}`} className="underline">
          Fiche de l&apos;apporteur
        </Link>
      </p>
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
      ) : (
        vue.lignes.map((l) => (
          <LignePhotoConsole key={l.id} ligne={l} adminPrefix={adminPrefix} avecNom={false} />
        ))
      )}
    </div>
  );
}
