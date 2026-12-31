// Onglet « Indexation » (lot 6) et bloc « Sitemaps » de l'onglet Santé (lot 10).
// Composants serveur, LECTURE SEULE. Une valeur inconnue s'écrit « indisponible », jamais 0.

import { AdminBadge, AdminCard, AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import type {
  CleCouverture,
  FamillesEcran,
  GroupeCouverture,
  GroupeType,
  IndexationEcran,
  SitemapsEcran,
} from "@/server/seo-pilotage/ecran/indexation";
import { LIBELLES_CAUSE } from "@/server/seo-pilotage/diagnostic";
import type { GscSitemap } from "@/server/content-gen/seo/gsc-client";
import { formatJourIsoParis } from "@/lib/format-date-fr";

const COUVERTURES: Readonly<Record<CleCouverture, string>> = {
  indexe: "Présentes dans Google",
  explore_non_indexe: "Vues par Google mais pas retenues",
  detecte_non_indexe: "Connues de Google mais pas encore visitées",
  exclu: "Écartées (doublon, page masquée…)",
  autre: "Autres états",
};
const TYPES: Readonly<Record<string, string>> = {
  article: "Articles",
  actualite: "Actualités",
  guide: "Guides",
  ville: "Pages de villes",
  offre: "Offres",
  faq: "Questions fréquentes",
  institutionnel: "Pages de présentation",
  conversion: "Contact et réservation",
  galerie: "Galerie",
  autre: "Autres pages",
};
const FAMILLES: Readonly<Record<string, string>> = {
  kb_fact: "Fiches de connaissances",
  blog: "Articles du blog",
  villes: "Pages de villes",
  glossaire: "Glossaire",
  actualites: "Actualités",
  service_ville: "Services par ville",
  faq: "Questions fréquentes",
};
const pourcent = (v: number): string => `${Math.round(v * 100)} %`;
function tauxLisible(t: FamillesEcran["lignes"][number]["precedente"]): string {
  if (!t || t.taux === null || t.bas === null || t.haut === null) return "indisponible";
  return `${pourcent(t.taux)} (entre ${pourcent(t.bas)} et ${pourcent(t.haut)})`;
}

const nombre = (n: number | null): string =>
  n === null ? "indisponible" : new Intl.NumberFormat("fr-FR").format(n);

function Indisponible({ quoi }: { readonly quoi: string }) {
  return (
    <AdminCard>
      <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
        {quoi} : <strong>indisponible</strong> pour l&apos;instant. Ce n&apos;est pas un zéro : la
        donnée n&apos;a pas pu être lue.
      </p>
    </AdminCard>
  );
}

export function Indexation({ donnees }: { readonly donnees: IndexationEcran | null }) {
  if (donnees === null) return <Indisponible quoi="Les résultats du contrôle des pages" />;
  if (donnees.total === 0) {
    return (
      <AdminEmptyState
        title="Aucune page contrôlée"
        description="Le contrôle des pages chez Google n'a encore rien enregistré."
      />
    );
  }
  const colCouv: AdminTableColumn<GroupeCouverture>[] = [
    { key: "c", header: "État dans Google", cell: (g) => <strong>{COUVERTURES[g.cle]}</strong> },
    { key: "n", header: "Pages", align: "right", cell: (g) => nombre(g.nombre) },
    { key: "e", header: "Exemples", cell: (g) => g.exemples.slice(0, 3).join(", ") || "—" },
  ];
  const colType: AdminTableColumn<GroupeType>[] = [
    { key: "t", header: "Type de page", cell: (g) => TYPES[g.type] ?? g.type },
    { key: "n", header: "Pages contrôlées", align: "right", cell: (g) => nombre(g.total) },
    { key: "x", header: "Absentes de Google", align: "right", cell: (g) => nombre(g.nonIndexees) },
  ];
  return (
    <div className="space-y-6">
      <section aria-labelledby="idx-couv" className="space-y-2">
        <h2 id="idx-couv" className="text-base font-semibold">
          Par état d&apos;indexation
        </h2>
        <AdminTable
          columns={colCouv}
          rows={donnees.parCouverture}
          getRowId={(g) => g.cle}
          caption="Pages contrôlées, selon leur état dans Google"
        />
      </section>
      <section aria-labelledby="idx-type" className="space-y-2">
        <h2 id="idx-type" className="text-base font-semibold">
          Par type de page
        </h2>
        <AdminTable
          columns={colType}
          rows={donnees.parType}
          getRowId={(g) => g.type}
          caption="Pages absentes de Google, par type"
        />
      </section>
      {donnees.familles ? (
        <section aria-labelledby="idx-familles" className="space-y-2">
          <h2 id="idx-familles" className="text-base font-semibold">
            Vues par Google mais pas retenues, par famille de pages (échantillon)
          </h2>
          <p className="admin-meta-block">
            Semaine du {donnees.familles.semaine}. Estimation sur un tirage de pages, avec sa marge
            d&apos;incertitude.
          </p>
          <AdminTable
            columns={[
              { key: "f", header: "Famille", cell: (l) => FAMILLES[l.famille] ?? l.famille },
              {
                key: "n",
                header: "Pages inspectées",
                align: "right",
                cell: (l) => nombre(l.courante.n),
              },
              { key: "t", header: "Cette semaine", cell: (l) => tauxLisible(l.courante) },
              { key: "p", header: "Semaine précédente", cell: (l) => tauxLisible(l.precedente) },
            ]}
            rows={donnees.familles.lignes}
            getRowId={(l) => l.famille}
            caption="Part des pages vues mais non retenues, par famille"
          />
        </section>
      ) : null}
      <section aria-labelledby="idx-canon" className="space-y-2">
        <h2 id="idx-canon" className="text-base font-semibold">
          Pages dont Google a retenu une autre adresse que celle du site
        </h2>
        <AdminTable
          columns={[
            { key: "p", header: "Page", cell: (l) => l.chemin },
            { key: "g", header: "Adresse retenue par Google", cell: (l) => l.canoniqueGoogle },
            { key: "d", header: "Adresse indiquée par le site", cell: (l) => l.canoniqueDeclaree },
          ]}
          rows={donnees.canoniquesDivergentes}
          getRowId={(l) => l.chemin}
          emptyState={<AdminEmptyState title="Aucune divergence" description="Rien à signaler." />}
        />
      </section>
      {donnees.diagnostics && donnees.diagnostics.length > 0 ? (
        <section aria-labelledby="idx-diag" className="space-y-2">
          <h2 id="idx-diag" className="text-base font-semibold">
            Cause probable et correction conseillée
          </h2>
          <AdminTable
            columns={[
              { key: "p", header: "Page", cell: (l) => l.chemin },
              { key: "c", header: "Cause", cell: (l) => LIBELLES_CAUSE[l.cause] },
              {
                key: "r",
                header: "Correction (A : automatique, B : avec essai, C : à valider)",
                cell: (l) => `${l.recette.classe} — ${l.recette.titre}`,
              },
            ]}
            rows={donnees.diagnostics}
            getRowId={(l) => l.chemin}
          />
        </section>
      ) : null}
      <section aria-labelledby="idx-enrichis" className="space-y-2">
        <h2 id="idx-enrichis" className="text-base font-semibold">
          Résultats enrichis détectés
        </h2>
        {donnees.enrichis === null ? (
          <Indisponible quoi="Les résultats spéciaux dans Google (étoiles, questions…)" />
        ) : (
          <AdminTable
            columns={[
              { key: "p", header: "Page", cell: (l) => l.chemin },
              {
                key: "r",
                header: "Éléments détectés",
                cell: (l) =>
                  l.resumes.map((r) => (
                    <span key={r.type} className="mr-2 inline-flex items-center gap-1">
                      {r.type} ({r.elements})
                      {r.erreurs > 0 ? (
                        <AdminBadge tone="destructive">{r.erreurs} erreur(s)</AdminBadge>
                      ) : null}
                      {r.avertissements > 0 ? (
                        <AdminBadge tone="warning">{r.avertissements} alerte(s)</AdminBadge>
                      ) : null}
                    </span>
                  )),
              },
            ]}
            rows={donnees.enrichis}
            getRowId={(l) => l.chemin}
            emptyState={
              <AdminEmptyState
                title="Aucun résultat spécial"
                description="Rien n'a encore été relevé."
              />
            }
          />
        )}
      </section>
    </div>
  );
}

function dateLue(v: string | null): string {
  const t = v ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? formatJourIsoParis(new Date(t)) : "indisponible";
}

export function SitemapsSante({ donnees }: { readonly donnees: SitemapsEcran | null }) {
  if (donnees === null || donnees.etat === "eteint") {
    return (
      <p className="admin-meta-block">
        La lecture des plans du site est éteinte : rien n&apos;est demandé à Google.
      </p>
    );
  }
  if (donnees.etat === "indisponible")
    return <Indisponible quoi="Les plans du site envoyés à Google" />;
  const soumises = (s: GscSitemap) =>
    s.contenus.length ? s.contenus.reduce((a, c) => a + (c.soumises ?? 0), 0) : null;
  const colonnes: AdminTableColumn<GscSitemap>[] = [
    { key: "p", header: "Plan du site", cell: (s) => s.chemin },
    {
      key: "e",
      header: "Erreurs",
      align: "right",
      cell: (s) =>
        s.erreurs ? <AdminBadge tone="destructive">{s.erreurs}</AdminBadge> : nombre(s.erreurs),
    },
    {
      key: "a",
      header: "Avertissements",
      align: "right",
      cell: (s) =>
        s.avertissements ? (
          <AdminBadge tone="warning">{s.avertissements}</AdminBadge>
        ) : (
          nombre(s.avertissements)
        ),
    },
    { key: "s", header: "Adresses envoyées", align: "right", cell: (s) => nombre(soumises(s)) },
    {
      key: "i",
      header: "Lu par Google le",
      align: "right",
      cell: (s) =>
        s.derniereLecture ? (
          dateLue(s.derniereLecture)
        ) : s.chemin.endsWith("/sitemap-videos.xml") ? (
          <span>pas lu : ce plan répond 404 tant qu&apos;aucune vidéo n&apos;est publiée</span>
        ) : (
          "pas lu : Google ne donne aucune date"
        ),
    },
  ];
  return (
    <section aria-labelledby="sante-sitemaps" className="space-y-2">
      <h2 id="sante-sitemaps" className="text-base font-semibold">
        Plans du site envoyés à Google
      </h2>
      <p className="admin-meta-block">
        Le nombre d&apos;adresses réellement présentes dans Google se lit dans « Pages présentes
        dans Google » (onglet Google), raison par raison.
      </p>
      <AdminTable
        columns={colonnes}
        rows={donnees.sitemaps}
        getRowId={(s) => s.chemin}
        emptyState={
          <AdminEmptyState title="Aucun plan du site" description="Google n'en connaît pas." />
        }
      />
    </section>
  );
}

/** Quota de l'API d'indexation des offres d'emploi : envoyées aujourd'hui (jour du Pacifique) / 200. */
export function QuotaIndexationOffres({
  envoyees,
  quota,
  allume,
}: {
  readonly envoyees: number | null;
  readonly quota: number;
  readonly allume: boolean;
}) {
  return (
    <p className="admin-meta-block" data-testid="quota-indexation-offres">
      Offres d&apos;emploi signalées à Google aujourd&apos;hui : {nombre(envoyees)} / {quota},
      interrupteur {allume ? "allumé" : "éteint"}.
    </p>
  );
}
