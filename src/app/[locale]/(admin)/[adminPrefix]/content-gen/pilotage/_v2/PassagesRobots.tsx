// Onglet « Exploration » : passages des robots par code de réponse (relevé quotidien `exploration`).
// Composant serveur, LECTURE SEULE, +0 Ko de JavaScript client. Pas de relevé = dit, jamais 0.
import { AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import type {
  LigneRobot,
  VueRobots,
} from "@/server/seo-pilotage/lecture-unique/exploration-robots";
import { dateParis } from "./SanteFeux";

const nombre = (n: number): string => new Intl.NumberFormat("fr-FR").format(n);
const jourFr = (j: string): string => `${j.slice(8, 10)}/${j.slice(5, 7)}/${j.slice(0, 4)}`;

function Releve({ vue }: { readonly vue: VueRobots }) {
  const manquants = Math.max(0, vue.joursDemandes - vue.jours.length - vue.joursIncomplets);
  const colonnes: AdminTableColumn<LigneRobot>[] = [
    { key: "r", header: "Robot (déclaré)", cell: (l) => <strong>{l.robot}</strong> },
    { key: "t", header: "Passages", align: "right", cell: (l) => nombre(l.total) },
    ...vue.codes.map((c): AdminTableColumn<LigneRobot> => ({
      key: String(c),
      header: `Code ${c}`,
      align: "right",
      cell: (l) => {
        const n = l.parCode[String(c)];
        return n === undefined ? "—" : nombre(n);
      },
    })),
  ];
  return (
    <>
      <p className="text-sm">
        Relevé du {dateParis(vue.mesureLe)}. Jours comptés :{" "}
        {vue.jours.length > 0 ? vue.jours.map(jourFr).join(", ") : "aucun"}.
      </p>
      {vue.perime ? (
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          <strong>Relevé périmé</strong> : il n&apos;a pas été refait depuis plusieurs jours, ces
          chiffres sont anciens.
        </p>
      ) : null}
      {vue.joursIncomplets > 0 ? (
        <p className="text-sm">
          {vue.joursIncomplets > 1
            ? `${vue.joursIncomplets} jours incomplets, non comptés`
            : "1 jour incomplet, non compté"}{" "}
          (réponse de Cloudflare tronquée).
        </p>
      ) : null}
      {manquants > 0 ? (
        <p className="text-sm">
          {manquants > 1 ? `${manquants} jours` : "1 jour"} sans aucun passage rendu par Cloudflare.
        </p>
      ) : null}
      <AdminTable
        columns={colonnes}
        rows={vue.lignes}
        getRowId={(l) => l.robot}
        caption="Passages des robots, par code de réponse"
      />
      <p className="admin-meta-block">
        Nom déclaré par le robot, non vérifié : un programme peut se faire passer pour Googlebot. «
        — » : aucun passage relevé avec ce code. 200 : page servie ; 301 et 308 : redirigée ; 404 et
        410 : introuvable ; 5xx : erreur du site.
      </p>
    </>
  );
}

export function PassagesRobots({ vue }: { readonly vue: VueRobots | "illisible" | null }) {
  return (
    <section aria-labelledby="expl-robots" className="space-y-2">
      <h2 id="expl-robots" className="text-base font-semibold">
        Passages des robots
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
