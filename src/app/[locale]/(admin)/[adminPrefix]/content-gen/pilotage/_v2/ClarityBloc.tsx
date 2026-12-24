// Onglet « Prospects » : gêne des visiteurs par page, relevé Microsoft Clarity (R19). Composant
// serveur : +0 Ko de JavaScript client. Une source illisible s'écrit « indisponible », une mesure
// absente « non lu » : jamais un zéro, jamais « aucune gêne ».

import { AdminCard, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { AdminFeu } from "@/components/admin/ui/AdminFeu";
import { NOMS_MESURES } from "@/server/seo-pilotage/clarity/alertes";
import {
  LISTE_MESURES,
  type EtatsMesures,
  type Mesure,
  type PageClarity,
} from "@/server/seo-pilotage/clarity/releve";
import type { ClarityEcran, SemaineClarity } from "@/server/seo-pilotage/clarity/tache";

const nf = new Intl.NumberFormat("fr-FR");
const jour = (iso: string): string =>
  new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });

const colonnes = (etats: EtatsMesures): AdminTableColumn<PageClarity>[] => [
  { key: "page", header: "Page", cell: (p) => <span className="break-all">{p.chemin}</span> },
  ...LISTE_MESURES.map((m): AdminTableColumn<PageClarity> => ({
    key: m,
    header: NOMS_MESURES[m],
    align: "right",
    cell: (p) => {
      const c = p[m];
      if (c) return nf.format(c.evenements);
      // Mesure lue en entier et page absente de ses lignes : aucun signal. Sinon, on ne sait pas.
      return etats[m] === "lue" ? "aucun" : "non lu";
    },
  })),
];

function total(semaine: SemaineClarity, m: Mesure, etats: EtatsMesures): string {
  const n = semaine[m];
  if (n === null || etats[m] === "absente") return `${NOMS_MESURES[m]} non lu`;
  return `${NOMS_MESURES[m]} ${etats[m] === "partielle" ? "au moins " : ""}${nf.format(n)}`;
}

export function ClarityBloc({ donnees }: { readonly donnees: ClarityEcran | null }) {
  const derniere = donnees?.historique[donnees.historique.length - 1];
  const incompletes = donnees ? LISTE_MESURES.filter((m) => donnees.etats[m] !== "lue") : [];
  const complet = donnees?.dernierComplet ?? null;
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
            {donnees.perime ? (
              <AdminFeu etat="perime" />
            ) : incompletes.length > 0 ? (
              <AdminFeu etat="attention" libelle="Relevé incomplet" />
            ) : (
              <AdminFeu etat="ok" />
            )}
            <p className="admin-meta-block">Relevé du {jour(donnees.calculeLe)}.</p>
            {donnees.tronque ? (
              <p className="admin-meta-block">
                Relevé tronqué : Clarity rend au plus 1 000 lignes.
              </p>
            ) : null}
            {derniere ? (
              <p className="admin-meta-block">
                Total des 3 jours :{" "}
                {LISTE_MESURES.map((m) => total(derniere, m, donnees.etats)).join(", ")}
              </p>
            ) : null}
            {donnees.ecartees > 0 ? (
              <p className="admin-meta-block">
                {nf.format(donnees.ecartees)} ligne(s) écartée(s) : adresse privée, inconnue ou hors
                du site.
              </p>
            ) : null}
            {donnees.pages.length > 0 ? (
              <AdminTable
                columns={colonnes(donnees.etats)}
                rows={[...donnees.pages]}
                getRowId={(p) => p.chemin}
                caption="Pages avec le plus de signaux de gêne"
              />
            ) : (
              <p className="admin-meta-block">
                {incompletes.length > 0
                  ? "Aucun signal dans ce qui a été lu, mais le relevé est incomplet : rien à en conclure."
                  : "Aucune page publique avec un signal de gêne."}
              </p>
            )}
            {complet ? (
              <>
                <p className="admin-meta-block">
                  Dernier relevé avec les quatre mesures : {jour(complet.calculeLe)}.
                </p>
                {complet.pages.length > 0 ? (
                  <AdminTable
                    columns={colonnes(complet.etats)}
                    rows={[...complet.pages]}
                    getRowId={(p) => p.chemin}
                    caption="Pages du dernier relevé avec les quatre mesures"
                  />
                ) : null}
              </>
            ) : null}
          </>
        )}
      </div>
    </AdminCard>
  );
}
