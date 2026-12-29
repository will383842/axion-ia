// Relevé mensuel des apporteurs : statistiques et liste des périodes. Écran de lecture ;
// la préparation et l'envoi se font dans la page d'une période (`/releves/[periode]`).

import type { Metadata } from "next";
import Link from "next/link";

import { AdminCard, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { CartesReleves } from "@/components/admin/apporteurs/releves/CartesReleves";
import { ListePeriodes } from "@/components/admin/apporteurs/releves/ListePeriodes";
import { SerieDouzeMois } from "@/components/admin/apporteurs/releves/SerieDouzeMois";
import { lireVueStatistiques } from "@/features/apporteurs-reseau/releve-mensuel/statistiques";
import { gardePage } from "@/server/auth/garde-page";
import { CartesRelevesV10 } from "@/components/admin/apporteurs/v10/argent/CartesRelevesV10";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { RelevesDessin } from "@/components/admin/apporteurs/releves/dessin/RelevesDessin";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { peutEngager } from "@/server/auth/habilitations";

export const metadata: Metadata = { title: "Relevés mensuels | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
}

export default async function RelevesApporteursPage({ params }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  const base = `/fr/${adminPrefix}`;
  const vue = await lireVueStatistiques();
  if (consoleDessinActif()) {
    return (
      <RelevesDessin base={base} vue={vue} peutPreparer={peutEngager(acces.role, "facturer")} />
    );
  }

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link href={`${base}/apporteurs`} className="text-[length:var(--text-admin-sm)] underline">
        ← Apporteurs
      </Link>
      <AdminPageHeader
        title="Relevés mensuels des apporteurs"
        description="Un relevé d'information par apporteur et par mois (ce n'est pas une facture). Écran de lecture : pour préparer ou envoyer, ouvrez une période."
      />
      {consoleV10Active() ? (
        <CartesRelevesV10 cartes={vue.cartes} />
      ) : (
        <CartesReleves cartes={vue.cartes} />
      )}
      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-3)] font-semibold">Évolution sur 12 mois</h2>
        <SerieDouzeMois points={vue.serie} />
      </AdminCard>
      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-3)] font-semibold">Périodes</h2>
        <ListePeriodes base={base} periodes={vue.periodes} />
      </AdminCard>
    </div>
  );
}
