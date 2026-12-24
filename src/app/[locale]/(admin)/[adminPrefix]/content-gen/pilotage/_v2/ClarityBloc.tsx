// Onglet « Prospects » : gêne des visiteurs par page, relevé Microsoft Clarity (R19). Composant
// serveur : +0 Ko de JavaScript client. Une source illisible s'écrit « indisponible », jamais un zéro.

import { AdminCard, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { AdminFeu } from "@/components/admin/ui/AdminFeu";
import { NOMS_MESURES } from "@/server/seo-pilotage/clarity/alertes";
import { LISTE_MESURES, type PageClarity } from "@/server/seo-pilotage/clarity/releve";
import type { ClarityEcran } from "@/server/seo-pilotage/clarity/tache";

const nf = new Intl.NumberFormat("fr-FR");
const jour = (iso: string): string =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });

const colonnes: AdminTableColumn<PageClarity>[] = [
  { key: "page", header: "Page", cell: (p) => <span className="break-all">{p.chemin}</span> },
  ...LISTE_MESURES.map((m): AdminTableColumn<PageClarity> => ({
    key: m,
    header: NOMS_MESURES[m],
    align: "right",
    cell: (p) => {
      const c = p[m];
      return c ? nf.format(c.evenements) : "non lu";
    },
  })),
];

export function ClarityBloc({ donnees }: { readonly donnees: ClarityEcran | null }) {
  const derniere = donnees?.historique[donnees.historique.length - 1];
  return (
    <AdminCard>
      <div className="space-y-3">
        <h2 className="text-base font-semibold">Gêne des visiteurs, page par page</h2>
        <p className="admin-meta-block">
          Microsoft Clarity, un relevé par semaine qui ne couvre que les 3 derniers jours, visiteurs
          ayant accepté la mesure.
        </p>
        {donnees === null ? (
          <AdminFeu etat="indisponible" />
        ) : donnees.calculeLe === null ? (
          <AdminFeu etat="indisponible" libelle="Pas encore de relevé" />
        ) : (
          <>
            {donnees.perime ? <AdminFeu etat="perime" /> : <AdminFeu etat="ok" />}
            <p className="admin-meta-block">Relevé du {jour(donnees.calculeLe)}.</p>
            {donnees.tronque ? (
              <p className="admin-meta-block">
                Relevé tronqué : Clarity rend au plus 1 000 lignes.
              </p>
            ) : null}
            {derniere ? (
              <p className="admin-meta-block">
                Total des 3 jours :{" "}
                {LISTE_MESURES.map((m) => `${NOMS_MESURES[m]} ${nf.format(derniere[m])}`).join(
                  ", ",
                )}
              </p>
            ) : null}
            {donnees.pages.length > 0 ? (
              <AdminTable
                columns={colonnes}
                rows={[...donnees.pages]}
                getRowId={(p) => p.chemin}
                caption="Pages avec le plus de signaux de gêne"
              />
            ) : (
              <p className="admin-meta-block">Aucune page publique avec un signal de gêne.</p>
            )}
          </>
        )}
      </div>
    </AdminCard>
  );
}
