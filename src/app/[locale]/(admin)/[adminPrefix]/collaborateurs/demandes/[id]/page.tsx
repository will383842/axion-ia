/**
 * [E3] Fiche d'une demande venue d'une page : journal daté, message de l'entreprise, et
 * « Avant de rappeler » (demandes antérieures de la même entreprise). Lecture seule.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";
import { gardeLectureEchanges } from "@/features/dossier-client/acces";
import { hhMm, jjmm, lireDemande } from "@/server/equipe/demandes/console";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Demande d'une page | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

export default async function FicheDemandePage({
  params,
}: {
  params: Promise<{ locale: "fr" | "en"; adminPrefix: string; id: string }>;
}) {
  const { locale, adminPrefix, id } = await params;
  const base = `/${locale}/${adminPrefix}`;
  const acces = await gardeLectureEchanges(
    `${base}/login`,
    () => "Les demandes des pages sont réservées aux administrateurs.",
  );
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={base} />;

  const fiche = await lireDemande(id, new Date());
  if (!fiche) notFound();
  const { ligne } = fiche;

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title={`Demande de ${ligne.entreprise}`}
        description={`Reçue le ${jjmm(ligne.recueAt)} à ${hhMm(ligne.recueAt)} · page de ${ligne.pageDe}`}
      />
      <p className="mb-4 flex gap-4">
        <Link className="underline" href={`${base}/collaborateurs/demandes`}>
          ← Retour aux demandes
        </Link>
        <Link className="underline" href={`${base}/submissions/${fiche.submissionId}`}>
          Voir la demande
        </Link>
      </p>

      <section className="mb-6">
        <h2 className="mb-2 text-lg font-semibold">Message de l&apos;entreprise</h2>
        <p className="whitespace-pre-wrap">{fiche.message ?? "Aucun message."}</p>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-lg font-semibold">Journal</h2>
        <ul className="space-y-1">
          {fiche.journal.map((j, i) => (
            <li key={i}>
              {jjmm(j.quand)} à {hhMm(j.quand)} — {j.texte}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-semibold">Avant de rappeler</h2>
        {fiche.anterieures.length === 0 ? (
          <p>Aucune demande antérieure pour cette entreprise.</p>
        ) : (
          <ul className="space-y-1">
            {fiche.anterieures.map((a, i) => (
              <li key={i}>
                {jjmm(a.quand)} — {a.texte}
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminPageShell>
  );
}
