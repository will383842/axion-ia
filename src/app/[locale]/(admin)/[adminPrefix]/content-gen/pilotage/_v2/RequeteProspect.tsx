// Onglet « Google » : estimation « requête → prospect ». TOUJOURS marquée « estimé » : c'est une
// répartition au prorata des clics, jamais une mesure. Aucune donnée personnelle (comptes par page
// et par requête seulement) ; sous 3, « moins de 3 ». Composant serveur, +0 Ko de JS client.

import { AdminBadge, AdminCard, AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import type {
  EstimationRequeteProspect,
  LigneRequeteProspect,
} from "@/server/seo-pilotage/lecture-unique/requete-prospect";

const nombre = (n: number): string => new Intl.NumberFormat("fr-FR").format(n);

export function RequeteProspect({
  donnees,
}: {
  readonly donnees: EstimationRequeteProspect | null;
}) {
  if (donnees === null) {
    return (
      <AdminCard>
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          L&apos;estimation requête → prospect : <strong>indisponible</strong> pour l&apos;instant.
          Ce n&apos;est pas un zéro : la donnée n&apos;a pas pu être lue.
        </p>
      </AdminCard>
    );
  }
  const colonnes: AdminTableColumn<LigneRequeteProspect>[] = [
    { key: "req", header: "Ce que les gens tapent", cell: (l) => <strong>{l.requete}</strong> },
    { key: "clics", header: "Clics", align: "right", cell: (l) => nombre(l.clics) },
    {
      key: "prospects",
      header: "Prospects (estimé)",
      align: "right",
      cell: (l) => (
        <span>
          ≈ {nombre(l.prospectsEstimes)} <AdminBadge tone="info">estimé</AdminBadge>
        </span>
      ),
    },
  ];
  return (
    <div className="space-y-3">
      <p className="admin-meta-block">
        <AdminBadge tone="info">estimé</AdminBadge> Sur les {donnees.jours} derniers jours, les
        demandes (rendez-vous et formulaires) venues de la recherche Google, dont la page
        d&apos;arrivée est connue, sont réparties entre les recherches qui font venir cette page, au
        prorata de leurs clics. Ce n&apos;est pas une mesure : Google ne dit pas quelle recherche a
        fait venir quelle personne, et aucune personne n&apos;est reconnue ici. Sous 3, le chiffre
        n&apos;est pas montré ; une recherche à moins de 3 clics n&apos;est jamais nommée. Les
        arrivées déjà enregistrées restent comptées même si l&apos;enregistrement est éteint depuis
        (fenêtre de 90 jours, plus longue que celle de l&apos;onglet Prospects).
      </p>
      <p className="admin-meta-block">
        Demandes dont la page d&apos;arrivée est connue :{" "}
        <strong>{donnees.demandesAttribuees}</strong> (sans accord du visiteur, une demande reste «
        non attribuée »).
      </p>
      {donnees.vide ? (
        <AdminEmptyState
          title="Pas encore d'estimation"
          description="Aucune demande n'a de page d'arrivée connue : l'enregistrement de l'arrivée est éteint, ou aucun visiteur ne l'a accepté, ou aucune demande n'est arrivée sur la période."
        />
      ) : (
        <>
          <AdminTable
            columns={colonnes}
            rows={[...donnees.lignes]}
            getRowId={(l) => l.requete}
            caption="Recherches et prospects estimés"
            emptyState={
              <AdminEmptyState
                title="Aucune recherche au-dessus du seuil"
                description="Aucune recherche n'atteint 3 prospects estimés."
              />
            }
          />
          <p className="admin-meta-block">
            Recherches sous le seuil :{" "}
            {donnees.sousSeuil === "moins de 3" ? "moins de 3" : nombre(donnees.sousSeuil)}.
          </p>
        </>
      )}
    </div>
  );
}
