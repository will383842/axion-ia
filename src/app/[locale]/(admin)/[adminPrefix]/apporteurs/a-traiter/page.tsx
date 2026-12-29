/**
 * Console V10 — écran « À traiter » (lot IMP-17). Lecture seule, composant SERVEUR, zéro JavaScript.
 *
 * Chaque ligne vient de `compteursATraiter()` (la table unique d'IMP-04, lue aussi par la pastille du
 * rail) et mène à la liste FILTRÉE par l'adresse (`?file=<clé>`), jamais à l'écran entier. Rien n'est
 * écrit, rien n'est envoyé. Éteint (interrupteur console V10 absent) : la page n'existe pas (404).
 */
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { ListeATraiter } from "@/components/admin/apporteurs/v10/ListeATraiter";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { versementMensuelActif } from "@/features/apporteurs-reseau/interrupteur-versement-mensuel";
import { cleDeFile, compteursATraiter } from "@/server/admin/apporteurs-compteurs-a-traiter";
import { gardePage } from "@/server/auth/garde-page";
import { peutAgirSurLesApporteurs, peutEngager } from "@/server/auth/habilitations";

import { lireComplementATraiter } from "@/server/admin/apporteurs-complement-a-traiter";

import { ATraiterDessin } from "./_dessin/ATraiterDessin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "À traiter | Axion-IA.com Admin",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ATraiterPage({ params, searchParams }: PageProps) {
  if (!consoleV10Active()) notFound();
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  const sp = await searchParams;
  const base = `/fr/${adminPrefix}`;
  const [compteurs, complement] = await Promise.all([
    compteursATraiter(),
    lireComplementATraiter(base, new Date(), {
      contrats: peutAgirSurLesApporteurs(acces.role),
      ...(challengesPaliersActifs() && peutEngager(acces.role, "valider_prime")
        ? { origines: true }
        : {}),
      ...(versementMensuelActif() ? { echeances: true } : {}),
    }),
  ]);
  const active = cleDeFile(sp["file"]);
  const sansLiensReserves = !peutAgirSurLesApporteurs(acces.role);
  if (consoleDessinActif()) {
    return (
      <ATraiterDessin
        base={base}
        compteurs={compteurs}
        {...complement}
        active={active}
        sansLiensReserves={sansLiensReserves}
      />
    );
  }
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <AdminPageHeader
        title="À traiter"
        description="Ce qui attend un geste, rangé par famille. « En retard » : le délai prévu pour ce geste est dépassé."
      />
      <ListeATraiter
        base={base}
        compteurs={compteurs}
        {...complement}
        active={active}
        sansLiensReserves={sansLiensReserves}
      />
    </div>
  );
}
