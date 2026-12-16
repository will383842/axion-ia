/** F2 (lot L4) : modifier un type de collaborateur (textes du hub, couleur, ordre, actif, adresse). */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { FormulaireType } from "@/components/admin/collaborateurs/types/FormulaireType";
import { gardePageCollaborateurs } from "@/server/equipe-garde-page";
import { lireTypesConsole } from "@/server/equipe/types/lecture-console";
import { modifierTypeAction } from "@/server/actions/equipe/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Type de collaborateur | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

export default async function TypeCollaborateurPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string; slug: string }>;
  searchParams: Promise<{ erreur?: string }>;
}) {
  const { locale, adminPrefix, slug } = await params;
  const sp = await searchParams;
  const acces = await gardePageCollaborateurs(`/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }
  const base = `/${locale}/${adminPrefix}/collaborateurs/types`;
  const t = (await lireTypesConsole()).find((x) => x.type.slug === slug);
  if (!t) notFound();

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title={`Type : ${t.type.libelleInterne}`}
        description={`Hub : /fr/equipe/${t.type.hubSlug} · ${t.n} fiche(s) indexable(s)`}
      />
      <p className="mb-4">
        <Link className="underline" href={base}>
          ← Tous les types
        </Link>
      </p>
      {sp.erreur ? (
        <p role="alert" className="mb-4 font-medium">
          {sp.erreur}
        </p>
      ) : null}
      {acces.role === "super_admin" ? (
        <FormulaireType
          action={modifierTypeAction}
          retour={base}
          type={t.type}
          adresseFigee={t.publiees > 0}
        />
      ) : (
        <p>Modifier un type est réservé au super administrateur.</p>
      )}
    </AdminPageShell>
  );
}
