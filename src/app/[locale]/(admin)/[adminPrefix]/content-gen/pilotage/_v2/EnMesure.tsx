// Onglet « En mesure » (lot 3) : modifications déjà publiées, avec la date et l'échéance de mesure.
// Le bouton « Annuler » remet l'ancien texte (refusé si le texte a été retouché depuis).
import { AdminBadge, AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { annulerEnMesureSeo } from "@/server/actions/content-gen/pilotage-decider";
import type { EnMesureEcran } from "@/server/seo-pilotage/ecran/decisions";
import { jourFr, libelleChamp } from "./Propositions";

export function EnMesure({ lignes }: { readonly lignes: EnMesureEcran[] | null }) {
  if (lignes === null) {
    return (
      <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
        Les modifications en mesure : <strong>indisponible</strong> pour l&apos;instant. Ce
        n&apos;est pas un zéro : la liste n&apos;a pas pu être lue.
      </p>
    );
  }
  if (lignes.length === 0) {
    return (
      <AdminEmptyState
        title="Aucune modification en mesure"
        description="Les textes publiés après validation apparaîtront ici jusqu'à la fin de leur mesure."
      />
    );
  }
  const colonnes: AdminTableColumn<EnMesureEcran>[] = [
    { key: "page", header: "Page", cell: (l) => l.page },
    { key: "champ", header: "Champ", cell: (l) => libelleChamp(l.champ) },
    { key: "date", header: "Publiée le", cell: (l) => jourFr(l.appliqueeLe) },
    { key: "ech", header: "Fin de la mesure", cell: (l) => jourFr(l.echeance) },
    {
      key: "etat",
      header: "État",
      cell: (l) =>
        l.etat === "mesuree" ? (
          <AdminBadge tone="success">Mesurée</AdminBadge>
        ) : (
          <AdminBadge tone="info">En mesure</AdminBadge>
        ),
    },
    {
      key: "actions",
      header: "Décision",
      cell: (l) => (
        <form action={annulerEnMesureSeo}>
          <input type="hidden" name="modificationId" value={l.id} />
          <button
            type="submit"
            className="rounded border border-[color:var(--color-admin-accent)] px-3 py-1 text-sm text-[color:var(--color-admin-accent)]"
          >
            Annuler
          </button>
        </form>
      ),
    },
  ];
  return (
    <div className="space-y-2">
      <p className="admin-meta-block">
        La mesure compare la page à des pages témoins, 21 puis 28 jours après la publication.
      </p>
      <AdminTable
        columns={colonnes}
        rows={lignes}
        getRowId={(l) => l.id}
        caption="Modifications publiées et en cours de mesure"
      />
    </div>
  );
}
