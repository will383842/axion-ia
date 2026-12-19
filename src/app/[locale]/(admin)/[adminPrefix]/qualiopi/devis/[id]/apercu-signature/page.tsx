/**
 * Admin — Qualiopi · Aperçu de la page de signature d'un devis (lecture seule).
 *
 * Montre à l'administrateur la page que le client verra sur `/portail/signer/[token]`, SANS jeton,
 * SANS écriture, SANS e-mail et SANS création de lien. Le rendu est celui du formulaire public
 * (`PieceSignatureForm`), en mode `apercu` : bandeau fixe, bouton « Signer » désactivé.
 *
 * Server Component — garde de consultation, force-dynamic, noindex.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";

import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { PieceSignatureForm } from "@/components/portail/PieceSignatureForm";
import { gardePage } from "@/server/auth/garde-page";
import { peutOuvrirPiecePdf } from "@/server/qualiopi/documents/acces-piece";
import { lireApercuSignature } from "./lire-apercu";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Aperçu de la signature | Axion-IA Admin",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string; id: string }>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ApercuSignatureDevisPage({ params }: PageProps) {
  const { locale, adminPrefix, id } = await params;
  const acces = await gardePage("consultation", `/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }
  if (!UUID.test(id)) notFound();

  const apercu = await lireApercuSignature(id, { peutOuvrirPdf: peutOuvrirPiecePdf(acces.role) });
  if (apercu === null) notFound();

  const retour = (
    <Link
      href={`/${locale}/${adminPrefix}/qualiopi/devis/${id}`}
      className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-accent)] underline-offset-2 hover:underline"
    >
      ← Retour au devis
    </Link>
  );

  if (!apercu.ok) {
    return (
      <AdminPageShell width="wide">
        <div className="mb-[var(--space-admin-4)]">{retour}</div>
        <h1 className="text-lg font-semibold">{apercu.titre}</h1>
        <p className="mt-2 text-sm">{apercu.detail}</p>
      </AdminPageShell>
    );
  }

  return (
    <div>
      <div className="px-4 pt-4">{retour}</div>
      <PieceSignatureForm {...apercu.props} />
    </div>
  );
}
