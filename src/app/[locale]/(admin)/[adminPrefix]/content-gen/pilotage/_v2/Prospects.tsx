// Onglet « Prospects » (C7c) : sommes seulement, lecture de la source unique. Composant serveur.
// Une case de 1 ou 2 s'écrit « moins de 3 » ; une donnée illisible s'écrit « indisponible », jamais 0.

import {
  AdminBadge,
  AdminCard,
  AdminEmptyState,
  AdminStatCard,
  AdminTable,
} from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import type {
  Compte,
  CompteValeur,
  LignePage,
  LigneSansPassage,
  LigneValeur,
  ProspectsEcran,
  Repartition,
} from "@/server/seo-pilotage/ecran/prospects";

const nombre = (n: number): string => new Intl.NumberFormat("fr-FR").format(n);
export const texteCompte = (c: Compte): string =>
  c === "moins_de_3" ? "moins de 3" : c === "masque" ? "masqué" : nombre(c);
const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

function Titre({ id, children }: { readonly id: string; readonly children: React.ReactNode }) {
  return (
    <h2 id={id} className="text-lg font-semibold">
      {children}
    </h2>
  );
}

function Indispo({ quoi }: { readonly quoi: string }) {
  return (
    <AdminCard>
      <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
        {quoi} : <strong>indisponible</strong> pour l&apos;instant. Ce n&apos;est pas un zéro : la
        donnée n&apos;a pas pu être lue.
      </p>
    </AdminCard>
  );
}

function Arrivees({ a }: { readonly a: ProspectsEcran["arrivees"] }) {
  if (a.statut === "pas_de_releve") {
    return (
      <AdminEmptyState
        title="Pas encore de relevé"
        description="Les pages d'arrivée n'ont encore jamais été relevées sur ce serveur. Ce n'est ni un zéro, ni une panne."
      />
    );
  }
  if (a.statut !== "ok") return <Indispo quoi="Les pages d'arrivée des 28 derniers jours" />;
  const colonnes: AdminTableColumn<LignePage>[] = [
    { key: "page", header: "Page d'arrivée", cell: (l) => <code>{l.page}</code> },
    { key: "total", header: "Visites", align: "right", cell: (l) => texteCompte(l.total) },
    { key: "g", header: "Google", align: "right", cell: (l) => texteCompte(l.google) },
    { key: "b", header: "Bing", align: "right", cell: (l) => texteCompte(l.bing) },
    { key: "ia", header: "Assistants IA", align: "right", cell: (l) => texteCompte(l.ia) },
    { key: "d", header: "Accès direct", align: "right", cell: (l) => texteCompte(l.direct) },
    { key: "a", header: "Autres", align: "right", cell: (l) => texteCompte(l.autres) },
    {
      key: "appel",
      header: "Passés par la page de réservation",
      align: "right",
      cell: (l) => (l.versAppel === null ? "indisponible" : texteCompte(l.versAppel)),
    },
  ];
  const colSans: AdminTableColumn<LigneSansPassage>[] = [
    { key: "page", header: "Page d'arrivée", cell: (l) => <code>{l.page}</code> },
    { key: "v", header: "Visites", align: "right", cell: (l) => texteCompte(l.visites) },
  ];
  return (
    <div className="space-y-4">
      <p className="admin-meta-block">
        28 derniers jours
        {a.calculeLe ? ` · chiffres calculés le ${jourFr(a.calculeLe)}` : ""}. Sommes seulement : un
        chiffre de 1 ou 2 s&apos;écrit « moins de 3 », par prudence sur les données personnelles.
      </p>
      {a.ancien ? (
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          Attention : ces chiffres datent de plus de 3 jours ou n&apos;ont pas de date.
        </p>
      ) : null}
      {a.tronque ? (
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          La liste des pages est incomplète : la mesure a rendu plus de lignes que la limite.
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <AdminStatCard label="Visites (toutes sources)" value={texteCompte(a.totalVisites)} />
        {a.canaux.map((c) => (
          <AdminStatCard key={c.libelle} label={c.libelle} value={texteCompte(c.visites)} />
        ))}
      </div>
      <AdminTable
        columns={colonnes}
        rows={a.top}
        getRowId={(l) => l.page}
        caption="Les 10 pages d'arrivée les plus visitées"
        emptyState={
          <AdminEmptyState
            title="Aucune page d'arrivée"
            description="Rien n'a été mesuré sur les 28 derniers jours."
          />
        }
      />
      <h3 className="text-base font-semibold">Pages visitées sans passage vers la réservation</h3>
      {a.sansPassage === null ? (
        <Indispo quoi="La liste des pages sans passage vers la réservation" />
      ) : (
        <AdminTable
          columns={colSans}
          rows={a.sansPassage}
          getRowId={(l) => l.page}
          caption="Pages d'arrivée sans aucun passage vers la page de réservation"
          emptyState={
            <AdminEmptyState
              title="Aucune page dans ce cas"
              description="Chaque page d'arrivée un peu visitée a envoyé au moins un visiteur vers la réservation."
            />
          }
        />
      )}
    </div>
  );
}

function RepartitionListe({ r, quoi }: { readonly r: Repartition; readonly quoi: string }) {
  if (r.statut === "trop_peu") {
    return <p className="text-sm">Trop peu de {quoi} pour détailler.</p>;
  }
  return (
    <ul className="flex flex-wrap gap-2 text-sm">
      {r.lignes.map((l) => (
        <li key={l.libelle}>
          <AdminBadge tone="info">
            {l.estPage ? <code>{l.libelle}</code> : l.libelle} : {nombre(l.nombre)}
          </AdminBadge>
        </li>
      ))}
    </ul>
  );
}

function RendezVous({ r }: { readonly r: ProspectsEcran["rendezVous"] }) {
  if (r.statut === "eteint") {
    return (
      <AdminEmptyState
        title="Suivi pas encore allumé"
        description="Les rendez-vous ne sont pas encore reliés à leur page d'arrivée : le suivi est éteint sur ce serveur. Rien n'est collecté, rien n'est cassé."
      />
    );
  }
  if (r.statut === "indisponible") return <Indispo quoi="Les rendez-vous par page d'arrivée" />;
  if (r.total === 0) {
    return (
      <AdminEmptyState
        title="Aucun rendez-vous relié"
        description="Aucun rendez-vous pris avec accord du visiteur sur les 28 derniers jours."
      />
    );
  }
  return (
    <div className="space-y-3">
      {r.arreteLe ? (
        <p className="admin-meta-block">
          28 jours arrêtés au {jour(r.arreteLe)} et mis à jour une fois par semaine.
        </p>
      ) : null}
      <AdminStatCard label="Rendez-vous reliés (28 jours)" value={texteCompte(r.total)} />
      <h3 className="text-base font-semibold">Par source</h3>
      <RepartitionListe r={r.parCanal} quoi="rendez-vous" />
      <h3 className="text-base font-semibold">Par page d&apos;arrivée</h3>
      <RepartitionListe r={r.parPage} quoi="rendez-vous" />
    </div>
  );
}

const jour = (iso: string): string => {
  const d = new Date(iso);
  // `format` lève sur une date illisible : l'onglet entier tomberait.
  if (Number.isNaN(d.getTime())) return "jour inconnu";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" }).format(
    d,
  );
};

const texteValeur = (c: CompteValeur): string =>
  c === "masque" ? "masqué" : c === "indisponible" ? "indisponible" : nombre(c);

function Valeur({ v }: { readonly v: ProspectsEcran["valeur"] }) {
  if (v.statut === "eteint") {
    return (
      <AdminEmptyState
        title="Valeur par page pas encore allumée"
        description="Le croisement des pages d'arrivée avec les devis et les signatures est éteint sur ce serveur. Rien n'est lu, rien n'est cassé."
      />
    );
  }
  if (v.statut === "suivi_eteint") {
    return (
      <AdminEmptyState
        title="Suivi des arrivées éteint"
        description="Les pages d'arrivée des rendez-vous ne sont pas relevées sur ce serveur : la valeur par page ne peut pas être calculée."
      />
    );
  }
  if (v.statut === "releve_trop_recent") {
    return (
      <AdminEmptyState
        title="Relevé trop récent"
        description="Aucun rendez-vous n'est relié à sa page d'arrivée avant le début de cette semaine. Les comptes apparaîtront à partir de la semaine suivant le premier."
      />
    );
  }
  if (v.statut === "indisponible") return <Indispo quoi="La valeur par page" />;
  const colonnes: AdminTableColumn<LigneValeur>[] = [
    { key: "page", header: "Page d'arrivée", cell: (l) => <code>{l.page}</code> },
    { key: "t", header: "Rendez-vous tenus", align: "right", cell: (l) => texteValeur(l.tenus) },
    { key: "d", header: "Avec un devis", align: "right", cell: (l) => texteValeur(l.devis) },
    {
      key: "s",
      header: "Journées IA signées",
      align: "right",
      cell: (l) => texteValeur(l.signees),
    },
  ];
  return (
    <div className="space-y-3">
      <p className="admin-meta-block">
        90 jours, arrêtés au {jour(v.arreteLe)} et mis à jour une fois par semaine.
        {v.depuisLe ? ` Relevé depuis le ${jour(v.depuisLe)}.` : ""} Chaque personne ou entreprise
        cliente compte une fois, sur sa première page d&apos;arrivée des 90 jours. « Avec un devis »
        : parmi les rendez-vous tenus ; « signées » : parmi les devis. Seules les fiches clients de
        la console sont lues. Pour protéger les personnes, un chiffre de 1 ou 2, ou qui le ferait
        deviner par soustraction, est « masqué » ; une donnée incomplète est « indisponible ». Aucun
        montant.
      </p>
      <AdminTable
        columns={colonnes}
        rows={[...v.lignes]}
        getRowId={(l) => l.page}
        caption="Rendez-vous, devis et Journées IA par page d'arrivée"
        emptyState={
          <AdminEmptyState
            title="Aucune page à montrer"
            description={
              v.depuisLe
                ? "Aucune page publique n'a amené au moins 3 personnes à un rendez-vous depuis le début du relevé."
                : "Aucune page publique n'a amené au moins 3 personnes à un rendez-vous sur 90 jours."
            }
          />
        }
      />
    </div>
  );
}

function Contacts({ c }: { readonly c: ProspectsEcran["contacts"] }) {
  if (c.statut === "indisponible") return <Indispo quoi="Les demandes de contact" />;
  if (c.total === 0) {
    return (
      <AdminEmptyState
        title="Aucune demande"
        description="Aucune demande reçue par formulaire sur les 28 derniers jours."
      />
    );
  }
  return (
    <div className="space-y-3">
      <AdminStatCard label="Demandes reçues (28 jours)" value={texteCompte(c.total)} />
      <RepartitionListe r={c.parType} quoi="demandes" />
    </div>
  );
}

export function Prospects({ donnees }: { readonly donnees: ProspectsEcran | null }) {
  if (donnees === null) return <Indispo quoi="Les prospects" />;
  return (
    <div className="space-y-8" data-testid="prospects">
      <section aria-labelledby="pro-arrivees" className="space-y-3">
        <Titre id="pro-arrivees">Pages d&apos;arrivée</Titre>
        <Arrivees a={donnees.arrivees} />
      </section>
      <section aria-labelledby="pro-rdv" className="space-y-3">
        <Titre id="pro-rdv">Rendez-vous reliés à leur page d&apos;arrivée</Titre>
        <RendezVous r={donnees.rendezVous} />
      </section>
      <section aria-labelledby="pro-valeur" className="space-y-3">
        <Titre id="pro-valeur">Valeur par page d&apos;arrivée</Titre>
        <Valeur v={donnees.valeur} />
      </section>
      <section aria-labelledby="pro-contacts" className="space-y-3">
        <Titre id="pro-contacts">Demandes de contact</Titre>
        <Contacts c={donnees.contacts} />
      </section>
    </div>
  );
}
