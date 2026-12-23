// Onglet « Google », section « Résultats enrichis » : ce que l'inspection d'URL a lu sur nos pages
// (P-mesure-3). Composant serveur, +0 Ko de JavaScript. `null` = indisponible, jamais « 0 ».
import { AdminCard, AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { AdminCourbe } from "@/components/admin/ui/charts";
import type { SerieEnrichis, TotalEnrichi } from "@/server/seo-pilotage/lecture-unique/enrichis";

const nombre = (n: number): string => new Intl.NumberFormat("fr-FR").format(n);
const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const COURBES_MAX = 4;

type Ligne = TotalEnrichi & { readonly type: string };

export function EnrichisInspection({ donnees }: { readonly donnees: SerieEnrichis | null }) {
  if (donnees === null) {
    return (
      <AdminCard>
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          <strong>Indisponible</strong> pour l&apos;instant : le relevé des pages n&apos;a pas pu
          être lu (ce n&apos;est pas un zéro).
        </p>
      </AdminCard>
    );
  }
  const dernier = donnees.jours.at(-1);
  if (!dernier) {
    return (
      <AdminCard>
        <AdminEmptyState
          title="Pas encore de relevé"
          description="Aucune page inspectée n'a encore été archivée."
        />
      </AdminCard>
    );
  }
  const lignes: Ligne[] = Object.entries(dernier.types)
    .map(([type, t]) => ({ type, ...t }))
    .sort((a, b) => b.pages - a.pages || a.type.localeCompare(b.type));
  const colonnes: AdminTableColumn<Ligne>[] = [
    { key: "t", header: "Type", cell: (l) => <span className="break-all">{l.type}</span> },
    { key: "p", header: "Pages", align: "right", cell: (l) => nombre(l.pages) },
    { key: "v", header: "Éléments valides", align: "right", cell: (l) => nombre(l.valides) },
    { key: "e", header: "Éléments lus", align: "right", cell: (l) => nombre(l.elements) },
    { key: "x", header: "Erreurs", align: "right", cell: (l) => nombre(l.erreurs) },
    { key: "a", header: "Avertissements", align: "right", cell: (l) => nombre(l.avertissements) },
  ];
  return (
    <AdminCard>
      <div className="space-y-4">
        <p className="admin-meta-block">
          Ce que Google lit dans nos pages, au dernier état connu de {nombre(dernier.chemins)} pages
          au {jourFr(dernier.jour)}. Seule une partie des pages est inspectée chaque jour : la
          couverture grandit avec le temps.
          {donnees.tronque ? " Les jours les plus anciens ne sont pas affichés." : ""}
        </p>
        <AdminTable
          columns={colonnes}
          rows={lignes}
          getRowId={(l) => l.type}
          emptyState={
            <AdminEmptyState
              title="Aucun résultat enrichi"
              description="Les pages inspectées n'en portent aucun."
            />
          }
        />
        {lignes.slice(0, COURBES_MAX).map((l) => (
          <AdminCourbe
            key={l.type}
            titre={`${l.type} : éléments valides`}
            series={[
              {
                nom: "Éléments valides",
                valeurs: donnees.jours.map((j) => j.types[l.type]?.valides ?? 0),
              },
            ]}
            etiquettes={donnees.jours.map((j) => jourFr(j.jour).slice(0, 5))}
            vide="Aucune donnée par jour."
          />
        ))}
      </div>
    </AdminCard>
  );
}
