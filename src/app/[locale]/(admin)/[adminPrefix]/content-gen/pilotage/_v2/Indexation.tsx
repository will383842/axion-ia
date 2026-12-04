// Onglet « Indexation » (lot 6) et bloc « Sitemaps » de l'onglet Santé (lot 10).
// Composants serveur, LECTURE SEULE. Une valeur inconnue s'écrit « indisponible », jamais 0.

import { AdminBadge, AdminCard, AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import type {
  CleCouverture,
  GroupeCouverture,
  GroupeType,
  IndexationEcran,
  SitemapsEcran,
} from "@/server/seo-pilotage/ecran/indexation";
import type { GscSitemap } from "@/server/content-gen/seo/gsc-client";

const COUVERTURES: Readonly<Record<CleCouverture, string>> = {
  indexe: "Indexées",
  explore_non_indexe: "Explorées, non indexées",
  detecte_non_indexe: "Détectées, non indexées",
  exclu: "Exclues (doublon, noindex…)",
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
  if (donnees === null) return <Indisponible quoi="Les résultats de l'inspection" />;
  if (donnees.total === 0) {
    return (
      <AdminEmptyState
        title="Aucune page inspectée"
        description="L'inspection d'URL n'a encore rien enregistré."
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
    { key: "n", header: "Pages inspectées", align: "right", cell: (g) => nombre(g.total) },
    { key: "x", header: "Non indexées", align: "right", cell: (g) => nombre(g.nonIndexees) },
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
          caption="Pages inspectées par état dans Google"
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
          caption="Pages non indexées par type"
        />
      </section>
      <section aria-labelledby="idx-canon" className="space-y-2">
        <h2 id="idx-canon" className="text-base font-semibold">
          Page canonique choisie par Google différente de celle déclarée
        </h2>
        <AdminTable
          columns={[
            { key: "p", header: "Page", cell: (l) => l.chemin },
            { key: "g", header: "Choisie par Google", cell: (l) => l.canoniqueGoogle },
            { key: "d", header: "Déclarée", cell: (l) => l.canoniqueDeclaree },
          ]}
          rows={donnees.canoniquesDivergentes}
          getRowId={(l) => l.chemin}
          emptyState={<AdminEmptyState title="Aucune divergence" description="Rien à signaler." />}
        />
      </section>
      <section aria-labelledby="idx-enrichis" className="space-y-2">
        <h2 id="idx-enrichis" className="text-base font-semibold">
          Résultats enrichis détectés
        </h2>
        {donnees.enrichis === null ? (
          <Indisponible quoi="Les résultats enrichis" />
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
                        <AdminBadge tone="warning">{r.avertissements} avert.</AdminBadge>
                      ) : null}
                    </span>
                  )),
              },
            ]}
            rows={donnees.enrichis}
            getRowId={(l) => l.chemin}
            emptyState={
              <AdminEmptyState
                title="Aucun résultat enrichi"
                description="Rien n'a encore été relevé."
              />
            }
          />
        )}
      </section>
    </div>
  );
}

export function SitemapsSante({ donnees }: { readonly donnees: SitemapsEcran | null }) {
  if (donnees === null || donnees.etat === "eteint") {
    return (
      <p className="admin-meta-block">
        Lecture des sitemaps éteinte (GSC_SITEMAPS_LECTURE_ENABLED) : rien n&apos;est demandé à
        Google.
      </p>
    );
  }
  if (donnees.etat === "indisponible")
    return <Indisponible quoi="Les sitemaps déclarés à Google" />;
  const soumises = (s: GscSitemap) =>
    s.contenus.length ? s.contenus.reduce((a, c) => a + (c.soumises ?? 0), 0) : null;
  const indexees = (s: GscSitemap) =>
    s.contenus.length && s.contenus.every((c) => c.indexees !== null)
      ? s.contenus.reduce((a, c) => a + (c.indexees ?? 0), 0)
      : null;
  const colonnes: AdminTableColumn<GscSitemap>[] = [
    { key: "p", header: "Sitemap", cell: (s) => s.chemin },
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
    { key: "s", header: "URL soumises", align: "right", cell: (s) => nombre(soumises(s)) },
    { key: "i", header: "URL indexées", align: "right", cell: (s) => nombre(indexees(s)) },
  ];
  return (
    <section aria-labelledby="sante-sitemaps" className="space-y-2">
      <h2 id="sante-sitemaps" className="text-base font-semibold">
        Sitemaps déclarés à Google
      </h2>
      <AdminTable
        columns={colonnes}
        rows={donnees.sitemaps}
        getRowId={(s) => s.chemin}
        emptyState={
          <AdminEmptyState title="Aucun sitemap" description="Google n'en connaît pas." />
        }
      />
    </section>
  );
}
