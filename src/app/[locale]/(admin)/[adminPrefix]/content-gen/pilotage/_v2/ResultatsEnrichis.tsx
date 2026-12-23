// Onglet « Google », section « Résultats enrichis » (P-mesure-2) : affichages et clics par type
// d'apparence, jour par jour. Composant serveur, SVG côté serveur, +0 Ko de JavaScript.
// `null` = indisponible, jamais « 0 ».
import { AdminCard, AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { AdminCourbe } from "@/components/admin/ui/charts";
import type { TypeEnrichi, VueApparences } from "@/server/seo-pilotage/lecture-unique/apparences";

const nombre = (n: number | null): string =>
  n === null ? "—" : new Intl.NumberFormat("fr-FR").format(n);
const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Jours définitifs en ligne pleine ; jours provisoires à part, raccordés au dernier définitif. */
function seriesCourbe(jours: TypeEnrichi["jours"]) {
  const definitifs = {
    nom: "Affichages",
    valeurs: jours.map((j) => (j.provisoire ? Number.NaN : j.impressions)),
  };
  if (!jours.some((j) => j.provisoire)) return [definitifs];
  const provisoires = {
    nom: "Provisoire",
    valeurs: jours.map((j, i) =>
      j.provisoire || jours[i + 1]?.provisoire ? j.impressions : Number.NaN,
    ),
  };
  return [definitifs, provisoires];
}

/** Nombre de types tracés en courbe (les plus affichés). */
const COURBES_MAX = 4;

export function ResultatsEnrichis({ donnees }: { readonly donnees: VueApparences | null }) {
  if (donnees === null) {
    return (
      <AdminCard>
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          <strong>Indisponible</strong> pour l&apos;instant : l&apos;historique n&apos;a pas pu être
          lu (ce n&apos;est pas un zéro).
        </p>
      </AdminCard>
    );
  }
  const colonnes: AdminTableColumn<TypeEnrichi>[] = [
    { key: "t", header: "Type", cell: (l) => <span className="break-all">{l.type}</span> },
    { key: "i", header: "Affichages (28 j)", align: "right", cell: (l) => nombre(l.impressions28) },
    { key: "c", header: "Clics (28 j)", align: "right", cell: (l) => nombre(l.clics28) },
    {
      key: "r",
      header: "Par jour (28 j avant)",
      align: "right",
      cell: (l) => nombre(l.reference28),
    },
    {
      key: "m",
      header: "Par jour (3 derniers j)",
      align: "right",
      cell: (l) => nombre(l.moyenne3),
    },
  ];
  return (
    <AdminCard>
      <div className="space-y-4">
        <p className="admin-meta-block">
          Types d&apos;affichage que Google déclare pour la recherche web. Dernier jour définitif :{" "}
          {donnees.dernierJour ? jourFr(donnees.dernierJour) : "aucun"}. Les jours plus récents sont
          provisoires.
        </p>
        <AdminTable
          columns={colonnes}
          rows={[...donnees.types]}
          getRowId={(l) => l.type}
          emptyState={
            <AdminEmptyState
              title="Pas encore d'historique"
              description="Le premier relevé quotidien n'a encore rien archivé."
            />
          }
        />
        {donnees.types.slice(0, COURBES_MAX).map((t) => (
          <AdminCourbe
            key={t.type}
            titre={`${t.type} : affichages par jour`}
            series={seriesCourbe(t.jours)}
            etiquettes={t.jours.map((j) => jourFr(j.jour).slice(0, 5))}
            vide="Aucune donnée par jour."
          />
        ))}
      </div>
    </AdminCard>
  );
}
