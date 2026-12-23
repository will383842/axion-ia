/**
 * Console — « Données structurées » (P-dc-1) : verdict du JSON-LD servi, par gabarit.
 * Lecture seule, noindex, force-dynamic. Lit l'instantané écrit par la tâche `jsonld-validateur`.
 */
import type { Metadata } from "next";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";
import { prisma } from "@/lib/prisma";
import { CLE_CONFIG_JSONLD, lireInstantane } from "@/server/seo-pilotage/donnees-structurees";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Données structurées | Axion-IA.com",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
}

const LIBELLE: Record<string, string> = {
  ok: "Conforme",
  avertissement: "Avertissement",
  erreur: "Erreur",
  injoignable: "Page non lue",
};

export default async function DonneesStructureesPage({ params }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}/content-gen`} />;
  }
  // Même public que l'écran « Visibilité » : la garde d'écran ouvre aussi à d'autres rôles.
  if (!["super_admin", "admin", "editor"].includes(acces.role)) {
    return (
      <AccesRefuse
        motif="Cet écran est réservé aux administrateurs et aux éditeurs."
        retourHref={`/fr/${adminPrefix}/content-gen`}
      />
    );
  }
  const ligne = await prisma.contentGenConfig
    .findUnique({ where: { key: CLE_CONFIG_JSONLD } })
    .catch(() => null);
  const instantane = lireInstantane(ligne?.value);
  return (
    <div className="mx-auto max-w-4xl p-6">
      <h1 className="text-2xl font-semibold">Données structurées</h1>
      {instantane === null ? (
        <p className="mt-4">
          Aucun relevé : la validation quotidienne est éteinte (JSONLD_VALIDATEUR_ENABLED) ou
          n&apos;a pas encore tourné.
        </p>
      ) : (
        <>
          <p className="mt-2">Dernier relevé : {instantane.leJour}</p>
          <table className="mt-4 w-full text-left text-sm">
            <thead>
              <tr>
                <th>Gabarit</th>
                <th>Verdict</th>
                <th>Types trouvés</th>
                <th>Constats</th>
              </tr>
            </thead>
            <tbody>
              {instantane.lignes.map((l) => (
                <tr key={l.gabarit}>
                  <td>{l.gabarit}</td>
                  <td>{LIBELLE[l.verdict] ?? l.verdict}</td>
                  <td>{l.types.join(", ") || "—"}</td>
                  <td>{l.constats.map((c) => c.detail).join(" ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
