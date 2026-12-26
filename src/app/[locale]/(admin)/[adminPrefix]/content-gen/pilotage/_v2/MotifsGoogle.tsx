// Onglet « Google », section « Pages présentes dans Google » : raisons pour lesquelles des pages n'y sont pas (K5).
// Composant serveur, SVG côté serveur, +0 Ko de JavaScript. `null` = indisponible, jamais « 0 ».
import { AdminBadge, AdminCard, AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { AdminCourbe } from "@/components/admin/ui/charts";
import type { LigneMotif, VueMotifs } from "@/server/seo-pilotage/lecture-unique/motifs";

const nombre = (n: number | null): string =>
  n === null ? "indisponible" : new Intl.NumberFormat("fr-FR").format(n);
const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const jourCourt = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function Variation({ v }: { readonly v: number | null }) {
  if (v === null) return <span>indisponible</span>;
  if (v === 0) return <span>stable</span>;
  return <span>{v > 0 ? `+${v}` : `${v}`}</span>;
}

export function MotifsGoogle({ donnees }: { readonly donnees: VueMotifs | null }) {
  if (donnees === null) {
    return (
      <AdminCard>
        <div className="space-y-2">
          <h3 id="idx-motifs" className="text-base font-semibold">
            Raisons pour lesquelles des pages ne sont pas dans Google
          </h3>
          <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
            <strong>Indisponible</strong> pour l&apos;instant : pas encore de relevé quotidien (ce
            n&apos;est pas un zéro).
          </p>
        </div>
      </AdminCard>
    );
  }
  const colonnes: AdminTableColumn<LigneMotif>[] = [
    {
      key: "m",
      header: "Raison",
      cell: (l) => (
        <span>
          {l.libelleFr}
          {l.nouveau ? (
            <>
              {" "}
              <AdminBadge tone="warning">▲ Nouveau</AdminBadge>
            </>
          ) : null}
        </span>
      ),
    },
    { key: "g", header: "Selon Google", align: "right", cell: (l) => nombre(l.nombreGoogle) },
    { key: "r", header: "Vues par le robot", align: "right", cell: (l) => nombre(l.nombre) },
    { key: "v", header: "Variation", align: "right", cell: (l) => <Variation v={l.variation} /> },
  ];
  const presentes = donnees.csv.find((s) => s.code === "indexe")?.points ?? [];
  const non = donnees.csv.find((s) => s.code === "non_indexe")?.points ?? [];
  const jours = [...new Set([...presentes, ...non].map((p) => p.date))].sort();
  const val = (pts: ReadonlyArray<{ date: string; nombre: number }>, j: string) =>
    pts.find((p) => p.date === j)?.nombre ?? Number.NaN;
  return (
    <AdminCard>
      <div className="space-y-4">
        <h3 id="idx-motifs" className="text-base font-semibold">
          Raisons pour lesquelles des pages ne sont pas dans Google
        </h3>
        <p className="admin-meta-block">
          Mis à jour le {donnees.majLe ? jourFr(donnees.majLe) : "indisponible"}. « Selon Google »
          vient du dernier export déposé ci-dessous ; « Vues par le robot » est le nombre
          d&apos;adresses contrôlées par notre robot depuis 30 jours au plus.
        </p>
        <AdminTable
          columns={colonnes}
          rows={[...donnees.aujourdHui]}
          getRowId={(l) => l.code}
          emptyState={
            <AdminEmptyState
              title="Aucune raison relevée"
              description="Aucune adresse contrôlée."
            />
          }
        />
        {jours.length >= 2 ? (
          <AdminCourbe
            titre="Pages présentes et non présentes dans Google (exports déposés)"
            series={[
              { nom: "Présentes", valeurs: jours.map((j) => val(presentes, j)) },
              { nom: "Non présentes", valeurs: jours.map((j) => val(non, j)) },
            ]}
            etiquettes={jours.map(jourCourt)}
            vide="Déposez l'aperçu des pages de la Search Console pour tracer la courbe."
          />
        ) : (
          <p className="text-sm">
            Courbe : déposez l&apos;aperçu « Pages » de la Search Console (ci-dessous) pour la
            tracer.
          </p>
        )}
      </div>
    </AdminCard>
  );
}
