// Onglet « Exploration » (K6, V2-4 c) : les adresses que Google connaît, famille par famille, et ce qu'on en
// attend. Composant serveur, LECTURE SEULE, +0 Ko de JavaScript client. Une valeur inconnue s'écrit
// « indisponible », jamais 0. Les chiffres viennent de `lecture-unique/inventaire.ts` (source unique).

import Link from "next/link";
import {
  AdminBadge,
  AdminCard,
  AdminEmptyState,
  AdminStatCard,
  AdminTable,
} from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import type {
  LigneFamilleInventaire,
  VueInventaire,
} from "@/server/seo-pilotage/lecture-unique/inventaire";

const FAMILLES: Readonly<Record<string, string>> = {
  en: "Pages en anglais (redirigées)",
  http_www: "Anciennes adresses http:// et www.",
  sans_fr: "Adresses sans /fr/ (redirigées)",
  faq_track_b: "Questions fréquentes non indexées",
  ville_hors_liste: "Pages de villes hors liste",
  service_ville: "Services par ville",
  telecharger: "Téléchargements",
  appel_reserver: "Réservation d'appel",
  parametre_suivi: "Adresses avec paramètre de suivi",
  markdown: "Versions texte (markdown)",
  galerie_inconnue: "Galerie : adresses inconnues",
  offre_close: "Offres closes",
  siteroute_indexable: "Pages du site à indexer",
  mal_codee: "Adresses mal codées",
  a_classer: "À classer",
};
const nom = (famille: string): string => FAMILLES[famille] ?? famille;
const nombre = (n: number | null): string =>
  n === null ? "indisponible" : new Intl.NumberFormat("fr-FR").format(n);

/** Adresses « voulues » : celles dont on connaît l'attente (tout sauf « à classer »). */
const voulues = (l: LigneFamilleInventaire): number =>
  Object.entries(l.parEtatAttendu).reduce((s, [etat, n]) => (etat === "a_classer" ? s : s + n), 0);

const dateFr = (jour: string): string =>
  `${jour.slice(8, 10)}/${jour.slice(5, 7)}/${jour.slice(0, 4)}`;

export function Exploration({
  inventaire,
  adminPrefix,
}: {
  /** `null` = illisible, vide ou pas encore passé : jamais un zéro. */
  readonly inventaire: VueInventaire | null | undefined;
  readonly adminPrefix: string;
}) {
  if (inventaire === null || inventaire === undefined) {
    return (
      <AdminEmptyState
        title="Inventaire indisponible"
        description="La liste des adresses connues de Google n'a pas encore été relevée, ou n'a pas pu être lue. Ce n'est pas un zéro : rien n'est perdu, rien n'est à faire ici."
      />
    );
  }
  const colonnes: AdminTableColumn<LigneFamilleInventaire>[] = [
    { key: "f", header: "Famille d'adresses", cell: (l) => <strong>{nom(l.famille)}</strong> },
    { key: "t", header: "Adresses", align: "right", cell: (l) => nombre(l.total) },
    { key: "v", header: "Dont voulues", align: "right", cell: (l) => nombre(voulues(l)) },
    {
      key: "e",
      header: "Écarts",
      align: "right",
      cell: (l) =>
        l.ecarts === null ? (
          "indisponible"
        ) : l.ecarts > 0 ? (
          <AdminBadge tone="warning">{nombre(l.ecarts)}</AdminBadge>
        ) : (
          nombre(0)
        ),
    },
  ];
  return (
    <div className="space-y-6">
      <p className="text-base font-semibold">
        Google connaît {nombre(inventaire.total)} adresses d&apos;Axion-IA.com, le robot en suit{" "}
        {nombre(inventaire.suivies)}.
      </p>
      <p className="admin-meta-block">
        Mis à jour le {inventaire.majLe === null ? "date inconnue" : dateFr(inventaire.majLe)}
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <AdminStatCard label="Adresses connues" value={nombre(inventaire.total)} />
        <AdminStatCard label="Suivies par le robot" value={nombre(inventaire.suivies)} />
        <AdminStatCard
          label="Hors de nos pages, déjà contrôlées"
          value={nombre(inventaire.horsListeInspectees)}
        />
        <AdminStatCard
          label="Écarts sur les pages à indexer"
          value={nombre(inventaire.ecartsIndexables)}
        />
      </div>
      <section aria-labelledby="expl-familles" className="space-y-2">
        <h2 id="expl-familles" className="text-base font-semibold">
          Par famille d&apos;adresses
        </h2>
        <AdminTable
          columns={colonnes}
          rows={inventaire.parFamille}
          getRowId={(l) => l.famille}
          caption="Adresses connues de Google, par famille, avec ce qu'on en attend"
        />
        <p className="admin-meta-block">
          Un écart : Google contredit ce qu&apos;on attend (par exemple une page à indexer que
          Google tient pour « noindex »).
        </p>
      </section>
      <AdminCard variant="compact" as="section">
        <div className="space-y-1">
          <h2 className="text-base font-semibold">À classer</h2>
          <p className="text-sm">
            {nombre(inventaire.aClasser)} {inventaire.aClasser > 1 ? "adresses" : "adresse"} sans
            famille connue.
          </p>
          <Link
            href={`/fr/${adminPrefix}/site-explorer`}
            className="inline-block min-h-[44px] py-2 font-semibold text-[color:var(--color-admin-accent)] underline"
          >
            Ouvrir l&apos;explorateur du site
          </Link>
        </div>
      </AdminCard>
    </div>
  );
}
