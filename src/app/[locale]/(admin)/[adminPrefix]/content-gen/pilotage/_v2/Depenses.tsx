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
  type JournalEquipe,
  type RapportsEquipe,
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
  const manquants = j.modelesSansPrix ?? [];
  return (
    <div className="space-y-6">
      {manquants.length > 0 ? (
        <AdminCard>
          <p className="text-sm font-semibold">Appels de ce mois-ci comptés à 0 $</p>
          <ul className="mt-1 list-disc pl-5 text-sm">
            {manquants.map((m) => (
              <li key={`${m.provider}|${m.model}`}>
                {m.provider} · {m.model} : {m.appels} appel{m.appels > 1 ? "s" : ""}
              </li>
            ))}
          </ul>
          <p className="admin-meta-block">
            Prix absent de la table, ou montant trop petit pour être enregistré (moins d&apos;un
            dix-millième de dollar). Aucun prix n&apos;est estimé ici.
          </p>
        </AdminCard>
      ) : null}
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

/**
 * Jauge SVG rendue côté serveur : la valeur est AUSSI écrite en toutes lettres à côté (jamais la
 * couleur seule). Sont montrés le consommé et la part du plafond ;
 * le montant du plafond n'est PAS affiché (jamais écrit dans le dépôt public) : il est lu dans les variables
 * du serveur, d'où la mention « secret GitHub » des cartes voisines.
 */
function Jauge({
  libelle,
  consomme,
  restant,
}: {
  readonly libelle: string;
  readonly consomme: number;
  readonly restant: number | null;
}) {
  if (restant === null) {
    // Plafond non renseigné : le consommé seul, ni pourcentage ni conclusion.
    return (
      <div>
        <p className="text-sm">
          <strong>{libelle}</strong> : {formaterDollars(consomme)} — plafond non renseigné
        </p>
      </div>
    );
  }
  const total = consomme + restant;
  const atteint = restant <= 0;
  const part = atteint ? 1 : total > 0 ? Math.min(1, consomme / total) : 0;
  const pct = Math.round(part * 100);
  return (
    <div>
      <p className="text-sm">
        <strong>{libelle}</strong> : {formaterDollars(consomme)}
        {atteint ? " — plafond atteint" : ` (${pct} %)`}
      </p>
      <svg
        role="img"
        aria-label={`${libelle} : ${pct} % du plafond${atteint ? ", plafond atteint" : ""}`}
        viewBox="0 0 100 6"
        preserveAspectRatio="none"
        className="mt-1 h-2 w-full"
      >
        <rect x="0" y="0" width="100" height="6" fill="var(--color-admin-neutral-soft)" />
        <rect
          x="0"
          y="0"
          width={part * 100}
          height="6"
          fill={atteint ? "var(--color-admin-destructive)" : "var(--color-admin-accent)"}
        />
      </svg>
    </div>
  );
}

function JournalEquipeBloc({ j }: { readonly j: JournalEquipe }) {
  const colonnesComptes: AdminTableColumn<JournalEquipe["parCompte"][number]>[] = [
    { key: "c", header: "Compte", cell: (l) => <strong>{l.compte}</strong> },
    { key: "n", header: "Passages", align: "right", cell: (l) => l.passages },
    { key: "m", header: "Ce mois-ci", align: "right", cell: (l) => formaterDollars(l.moisUnites) },
  ];
  return (
    <div className="space-y-4">
      {j.aucunPassagePaye ? (
        <AdminEmptyState
          title="Aucun passage payé ce mois"
          description="Aucune dépense de l'équipe n'a été enregistrée depuis le 1er du mois. La routine du lundi (forfait) ne coûte rien."
        />
      ) : null}
      {/* Les jauges restent affichées à zéro en début de mois : jamais masquées. */}
      <div className="space-y-3">
        <Jauge libelle="Ce mois" consomme={j.moisUnites} restant={j.restantMoisUnites} />
        <Jauge
          libelle="Cette semaine"
          consomme={j.semaineUnites}
          restant={j.restantSemaineUnites}
        />
        <Jauge libelle="Aujourd'hui" consomme={j.jourUnites} restant={j.restantJourUnites} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <AdminStatCard
            label="Plafond par passage"
            value="secret GitHub"
            meta="Appliqué : le secret GitHub. Ici, la console calcule avec les réglages du serveur."
          />
          <AdminStatCard
            label="Plafond du mois"
            value="secret GitHub"
            meta="Appliqué : le secret GitHub. Ici, la console calcule avec les réglages du serveur."
          />
        </div>
        <p className="text-sm">
          {j.dernierPassage ? (
            <>
              Dernier passage : <strong>{formaterDollars(j.dernierPassage.unites)}</strong> (compte{" "}
              {j.dernierPassage.compte})
            </>
          ) : null}
        </p>
      </div>
      {j.nonSoldees.map((n) => (
        <p key={n.id} role="status" className="text-sm">
          <AdminBadge tone="warning" forme="triangle">
            Non soldée
          </AdminBadge>{" "}
          compte {n.compte}
          {n.runId ? `, passage ${n.runId}` : ""} : comptée au maximum (
          {formaterDollars(n.reserveUnites)}),{" "}
          {n.ageHeures === null
            ? "date de réservation illisible"
            : `réservée il y a ${n.ageHeures} h`}
          .
        </p>
      ))}
      {j.depassements.map((d, k) => (
        <p key={`${d.runId ?? "x"}-${k}`} role="status" className="text-sm">
          <AdminBadge tone="destructive" forme="carre">
            Dépassement
          </AdminBadge>{" "}
          compte {d.compte}
          {d.runId ? `, passage ${d.runId}` : ""} : {formaterDollars(d.depassUnites)} au-dessus de
          la réservation (coût compté : {formaterDollars(d.unites)}).
        </p>
      ))}
      {j.aVerifier > 0 ? (
        <p role="status" className="text-sm">
          <AdminBadge tone="warning" forme="triangle">
            À vérifier
          </AdminBadge>{" "}
          {j.aVerifier} passage{j.aVerifier > 1 ? "s" : ""} ce mois-ci : le coût annoncé par
          l&apos;outil et le coût recalculé diffèrent de plus de 5 %.
        </p>
      ) : null}
      {j.parCompte.length > 0 ? (
        <AdminTable
          caption="Dépenses de l'équipe par compte (ce mois-ci)"
          columns={colonnesComptes}
          rows={[...j.parCompte]}
          getRowId={(l) => l.compte}
        />
      ) : null}
      <p className="admin-meta-block text-sm">
        Forfait Max (routine du lundi) : 0 $, hors plafonds. Une réservation jamais soldée reste
        comptée au maximum.
      </p>
    </div>
  );
}

function RapportsBloc({ r, differe }: { readonly r: RapportsEquipe; readonly differe: boolean }) {
  const colonnes: AdminTableColumn<SemaineEquipe>[] = [
    { key: "s", header: "Semaine", cell: (l) => <strong>{l.semaine}</strong> },
    { key: "n", header: "Rapports", align: "right", cell: (l) => l.nbRapports },
    {
      key: "c",
      header: "Coût annoncé",
      align: "right",
      cell: (l) => (l.unites === null ? "non indiqué" : formaterDollars(l.unites)),
    },
  ];
  return (
    <div className="space-y-3">
      <p className="text-sm">
        Coût annoncé par les rapports ce mois-ci, à titre d&apos;information :{" "}
        <strong>{r.moisUnites === null ? "incomplet" : formaterDollars(r.moisUnites)}</strong>
        {r.moisUnites === null ? " (un rapport ne donne pas son coût)" : ""}.
      </p>
      {differe ? (
        <p role="status" className="text-sm">
          <AdminBadge tone="warning" forme="triangle">
            À vérifier
          </AdminBadge>{" "}
          Les rapports et le journal des dépenses diffèrent : le chiffre du journal fait foi.
        </p>
      ) : null}
      {r.semaines.length === 0 ? (
        <AdminEmptyState
          title="Aucun rapport de l'équipe"
          description="Aucun passage de l'équipe n'a encore été reçu."
        />
      ) : (
        <AdminTable
          caption="Coût annoncé par les rapports, par semaine"
          columns={colonnes}
          rows={[...r.semaines]}
          getRowId={(l) => l.semaine}
        />
      )}
    </div>
  );
}

function Equipe({ e }: { readonly e: DepensesEquipe }) {
  return (
    <div className="space-y-6">
      {e.journal ? (
        <JournalEquipeBloc j={e.journal} />
      ) : (
        <Indisponible quoi="Le journal des dépenses de l'équipe" />
      )}
      {e.rapports ? (
        <RapportsBloc r={e.rapports} differe={e.rapportDiffere} />
      ) : (
        <Indisponible quoi="Les rapports de l'équipe" />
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
        Montants en dollars, heure de Paris. Mis à jour le {jourFr(lueLe)}. Les dépenses de
        l&apos;équipe d&apos;agents sont lues dans son propre journal et ne sont pas incluses dans
        les totaux ci-dessus.
      </p>
      <section aria-labelledby="sec-dep-journal" className="space-y-3">
        <h2 id="sec-dep-journal" className="text-lg font-semibold">
          Appels facturés par poste
        </h2>
        {donnees.journal ? <Journal j={donnees.journal} /> : <Indisponible quoi="Les dépenses" />}
      </section>
      <section aria-labelledby="sec-dep-equipe" className="space-y-3">
        <h2 id="sec-dep-equipe" className="text-lg font-semibold">
          Équipe d&apos;agents
        </h2>
        <Equipe e={donnees.equipe} />
      </section>
    </div>
  );
}
