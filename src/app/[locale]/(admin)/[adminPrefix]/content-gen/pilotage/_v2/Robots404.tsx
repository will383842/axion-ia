// Onglet « Exploration » : adresses introuvables (404) demandées par les robots d'IA, par forme d'adresse.
// Composant serveur, LECTURE SEULE, +0 Ko de JavaScript client. Pas de relevé = dit, jamais 0.
import { AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import type { VueRobots404 } from "@/server/seo-pilotage/lecture-unique/robots-404";
import { dateParis } from "./SanteFeux";

const nombre = (n: number): string => new Intl.NumberFormat("fr-FR").format(n);
const jourFr = (j: string): string => `${j.slice(8, 10)}/${j.slice(5, 7)}/${j.slice(0, 4)}`;

type Ligne = VueRobots404["robots"][number];

const COLONNES: AdminTableColumn<Ligne>[] = [
  { key: "r", header: "Robot (déclaré)", cell: (l) => <strong>{l.robot}</strong> },
  { key: "t", header: "404 en tout", align: "right", cell: (l) => nombre(l.total) },
  {
    key: "g",
    header: "Formes d'adresses les plus demandées",
    cell: (l) => (
      <ul>
        {l.gabarits.map((g) => (
          <li key={g.gabarit} className="break-all">
            {g.gabarit} : {nombre(g.nombre)}
          </li>
        ))}
      </ul>
    ),
  },
];

function Releve({ vue }: { readonly vue: VueRobots404 }) {
  return (
    <>
      <p className="text-sm">
        Relevé du {dateParis(vue.mesureLe)}. Jours comptés : {vue.jours.map(jourFr).join(", ")}.
        {vue.joursIncomplets > 0
          ? ` Jours incomplets, non comptés : ${nombre(vue.joursIncomplets)}.`
          : ""}
      </p>
      {vue.perime ? (
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          <strong>Relevé périmé</strong> : il n&apos;a pas été refait depuis plusieurs jours.
        </p>
      ) : null}
      {vue.robots.length === 0 ? (
        <p className="text-sm">Aucune adresse introuvable demandée par un robot d&apos;IA.</p>
      ) : (
        <AdminTable
          columns={COLONNES}
          rows={vue.robots}
          getRowId={(l) => l.robot}
          caption="Adresses introuvables demandées par les robots d'IA, par forme d'adresse"
        />
      )}
      <p className="admin-meta-block">
        L&apos;étoile remplace la fin de l&apos;adresse. Nom déclaré par le robot, non vérifié. Une
        404 sur « /api/markdown/… » est voulue quand la page n&apos;est pas indexée.
      </p>
    </>
  );
}

export function Robots404({ vue }: { readonly vue: VueRobots404 | "illisible" | null }) {
  return (
    <section aria-labelledby="expl-robots-404" className="space-y-2">
      <h2 id="expl-robots-404" className="text-base font-semibold">
        Adresses introuvables (404) par robot d&apos;IA
      </h2>
      {vue === "illisible" ? (
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          <strong>Indisponible</strong> : le relevé n&apos;a pas pu être lu. Ce n&apos;est pas un
          zéro.
        </p>
      ) : vue === null ? (
        <p className="text-sm">Pas encore de relevé. Ce n&apos;est pas un zéro.</p>
      ) : (
        <Releve vue={vue} />
      )}
    </section>
  );
}
