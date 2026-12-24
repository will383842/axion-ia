// Onglet « Exploration », bloc « Plans du site » (P-sitemap-1) : remplissage de chaque plan et constats sur
// l'index. Composant serveur, LECTURE SEULE, +0 Ko de JavaScript client.

import { AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import type { LignePlan, VuePlans } from "@/server/seo-pilotage/lecture-unique/plans-du-site";

const PALIERS: Record<LignePlan["palier"], string> = {
  ok: "Sous 60 %",
  attention: "Plus de 60 %",
  urgent: "Plus de 80 %",
};

const dateFr = (jour: string): string =>
  `${jour.slice(8, 10)}/${jour.slice(5, 7)}/${jour.slice(0, 4)}`;

const COLONNES: AdminTableColumn<LignePlan>[] = [
  { key: "p", header: "Plan", cell: (l) => l.chemin },
  {
    key: "r",
    header: "Remplissage",
    align: "right",
    cell: (l) => (l.part === null ? "indisponible" : `${Math.round(l.part * 100)} %`),
  },
  { key: "s", header: "Palier", cell: (l) => (l.part === null ? "—" : PALIERS[l.palier]) },
  { key: "d", header: "80 % vers le", cell: (l) => (l.date80 ? dateFr(l.date80) : "—") },
  { key: "c", header: "Constats", cell: (l) => l.constats.join(" ; ") || "aucun" },
];

export function PlansDuSite({
  vue,
}: {
  /** `undefined` = non chargé (rien affiché), `null` = illisible ou jamais écrit. */
  readonly vue: VuePlans | null | undefined;
}) {
  if (vue === undefined) return null;
  return (
    <section aria-labelledby="expl-plans" className="space-y-2">
      <h2 id="expl-plans" className="text-base font-semibold">
        Plans du site
      </h2>
      {vue === null ? (
        <p className="text-sm">
          Relevé indisponible : la mesure des plans est éteinte, n&apos;a pas encore passé ou
          n&apos;a pas pu être lue. Ce n&apos;est pas un zéro.
        </p>
      ) : (
        <>
          <p className="admin-meta-block">
            Dernier relevé : {vue.leJour ? dateFr(vue.leJour) : "indisponible"}.
          </p>
          <AdminTable
            columns={COLONNES}
            rows={[...vue.lignes]}
            getRowId={(l) => l.chemin}
            caption="Remplissage de chaque plan du site par rapport à sa limite la plus proche"
          />
        </>
      )}
    </section>
  );
}
