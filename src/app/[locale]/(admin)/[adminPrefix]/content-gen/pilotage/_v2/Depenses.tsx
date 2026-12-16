// Onglet « Dépenses » (C8b, plan J) : lecture seule, en dollars. Aucun calcul ici : tout vient de
// `lireDepenses` (source unique). Inconnu = « indisponible », jamais « 0 $ ».

import {
  AdminBadge,
  AdminCard,
  AdminEmptyState,
  AdminStatCard,
  AdminTable,
} from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import {
  formaterDollars,
  type DepensesEquipe,
  type DepensesJournal,
  type DepensesLues,
  type LigneFournisseur,
  type LignePoste,
  type SemaineEquipe,
} from "@/server/seo-pilotage/lecture-unique/depenses";

export type DonneesDepenses = DepensesLues | "reserve";

/** Jour affiché à l'heure de Paris (jamais le jour UTC : entre 0 h et 2 h, la veille s'afficherait). */
const jourFr = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "date inconnue";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
};

function Indisponible({ quoi }: { readonly quoi: string }) {
  return (
    <AdminCard>
      <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
        {quoi} : <strong>indisponible</strong> pour l&apos;instant. Ce n&apos;est pas 0 $ : la
        donnée n&apos;a pas pu être lue.
      </p>
    </AdminCard>
  );
}

function Journal({ j }: { readonly j: DepensesJournal }) {
  const colonnesPostes: AdminTableColumn<LignePoste>[] = [
    {
      key: "poste",
      header: "Poste",
      cell: (l) => (
        <span>
          <strong>{l.libelle}</strong>
          {l.lignesSansPrix > 0 ? (
            <>
              {" "}
              <AdminBadge tone="warning">
                {l.lignesSansPrix} appel{l.lignesSansPrix > 1 ? "s" : ""} sans prix connu
              </AdminBadge>
            </>
          ) : null}
        </span>
      ),
    },
    { key: "sept", header: "7 jours", align: "right", cell: (l) => formaterDollars(l.sept) },
    {
      key: "sem",
      header: "Cette semaine",
      align: "right",
      cell: (l) => formaterDollars(l.semaine),
    },
    { key: "mois", header: "Ce mois-ci", align: "right", cell: (l) => formaterDollars(l.mois) },
  ];
  const colonnesFournisseurs: AdminTableColumn<LigneFournisseur>[] = [
    { key: "f", header: "Fournisseur", cell: (l) => <strong>{l.provider}</strong> },
    { key: "sept", header: "7 jours", align: "right", cell: (l) => formaterDollars(l.sept) },
    {
      key: "sem",
      header: "Cette semaine",
      align: "right",
      cell: (l) => formaterDollars(l.semaine),
    },
    { key: "mois", header: "Ce mois-ci", align: "right", cell: (l) => formaterDollars(l.mois) },
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <AdminStatCard label="7 derniers jours" value={formaterDollars(j.total.sept)} />
        <AdminStatCard
          label={`Semaine ${j.periodes.semaineIso}`}
          value={formaterDollars(j.total.semaine)}
        />
        <AdminStatCard
          label={`Mois ${j.periodes.moisParis}`}
          value={formaterDollars(j.total.mois)}
        />
      </div>
      {j.lignesSansPrix > 0 ? (
        <p role="status" className="text-sm text-[color:var(--color-admin-warning-fg)]">
          {j.lignesSansPrix} appel{j.lignesSansPrix > 1 ? "s" : ""} ce mois-ci porte
          {j.lignesSansPrix > 1 ? "nt" : ""} des jetons mais aucun prix connu : les montants
          ci-dessous peuvent être sous-estimés.
        </p>
      ) : null}
      <AdminTable
        caption="Dépenses par poste"
        columns={colonnesPostes}
        rows={[...j.postes]}
        getRowId={(l) => l.cle}
      />
      <p className="admin-meta-block text-sm">
        Chaque montant est arrondi au cent à l&apos;affichage : la somme des postes affichés peut
        différer de quelques cents du total, sans que ce soit une erreur.
      </p>
      {j.parFournisseur.length === 0 ? (
        <AdminEmptyState
          title="Aucune dépense ce mois-ci"
          description="Aucun appel facturé n'a été enregistré sur la période."
        />
      ) : (
        <AdminTable
          caption="Dépenses par fournisseur"
          columns={colonnesFournisseurs}
          rows={[...j.parFournisseur]}
          getRowId={(l) => l.provider}
        />
      )}
    </div>
  );
}

function Equipe({ e }: { readonly e: DepensesEquipe }) {
  const colonnes: AdminTableColumn<SemaineEquipe>[] = [
    { key: "s", header: "Semaine", cell: (l) => <strong>{l.semaine}</strong> },
    { key: "n", header: "Rapports", align: "right", cell: (l) => l.nbRapports },
    {
      key: "c",
      header: "Coût",
      align: "right",
      cell: (l) => (l.unites === null ? "non indiqué" : formaterDollars(l.unites)),
    },
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <AdminStatCard
          label="Équipe SEO, ce mois-ci"
          value={e.moisUnites === null ? "incomplet" : formaterDollars(e.moisUnites)}
          {...(e.moisUnites === null ? { meta: "un rapport ne donne pas son coût" } : {})}
        />
        <AdminStatCard
          label="Plafond par passage"
          value="secret GitHub"
          meta="le plafond appliqué est celui du secret GitHub"
        />
        <AdminStatCard
          label="Plafond du mois"
          value="secret GitHub"
          meta="le plafond appliqué est celui du secret GitHub ; reste du mois : indisponible"
        />
      </div>
      {e.semaines.length === 0 ? (
        <AdminEmptyState
          title="Aucun rapport de l'équipe"
          description="Aucun passage de l'équipe n'a encore été reçu."
        />
      ) : (
        <AdminTable
          caption="Coût de l'équipe par semaine (lu dans les rapports)"
          columns={colonnes}
          rows={[...e.semaines]}
          getRowId={(l) => l.semaine}
        />
      )}
    </div>
  );
}

export function Depenses({
  donnees,
  lueLe,
}: {
  readonly donnees: DonneesDepenses;
  readonly lueLe: string;
}) {
  if (donnees === "reserve") {
    return (
      <AdminEmptyState
        title="Réservé aux administrateurs"
        description="Les dépenses ne sont visibles que pour les rôles super administrateur et administrateur."
      />
    );
  }
  return (
    <div className="space-y-8">
      <p className="admin-meta-block text-sm">
        Montants en dollars, heure de Paris. Mis à jour le {jourFr(lueLe)}. Le coût de l&apos;équipe
        SEO est lu dans ses rapports et n&apos;est pas inclus dans les totaux ci-dessus.
      </p>
      <section aria-labelledby="sec-dep-journal" className="space-y-3">
        <h2 id="sec-dep-journal" className="text-lg font-semibold">
          Appels facturés par poste
        </h2>
        {donnees.journal ? <Journal j={donnees.journal} /> : <Indisponible quoi="Les dépenses" />}
      </section>
      <section aria-labelledby="sec-dep-equipe" className="space-y-3">
        <h2 id="sec-dep-equipe" className="text-lg font-semibold">
          Équipe SEO
        </h2>
        {donnees.equipe ? (
          <Equipe e={donnees.equipe} />
        ) : (
          <Indisponible quoi="Le coût de l'équipe" />
        )}
      </section>
    </div>
  );
}
