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
import type { VueSortiesPlan } from "@/server/seo-pilotage/lecture-unique/sorties-plan";
import type {
  LigneFamilleInventaire,
  VueInventaire,
} from "@/server/seo-pilotage/lecture-unique/inventaire";

/** Libellé de chaque famille de `inventaire/familles.ts` (un essai refuse une famille sans libellé). */
export const FAMILLES: Readonly<Record<string, string>> = {
  au_plan: "Pages du plan du site, à indexer",
  lien_personnel: "Pages à lien personnel, hors de Google",
  espace_ou_service: "Espaces connectés et pages de service, hors de Google",
  fichier_technique: "Fichiers techniques (images, scripts, icônes…)",
  api: "Adresses de service (api), fermées aux robots",
  departement_sans_contenu: "Départements sans collaborateur ni contenu",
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
  markdown_ferme: "Versions texte de pages non indexées (404 voulue)",
  page_redirigee: "Pages redirigées exprès",
  page_canonique_ailleurs: "Pages dont l'adresse de référence est une autre page",
  page_privee: "Pages privées (connexion ou lien personnel)",
  page_fermee: "Pages fermées à Google exprès",
  page_eteinte: "Pages éteintes exprès (404)",
  galerie_inconnue: "Galerie : adresses inconnues",
  offre_close: "Offres closes",
  siteroute_indexable: "Pages du site à indexer",
  mal_codee: "Adresses mal codées",
  a_classer: "À classer",
};
const nom = (famille: string): string => FAMILLES[famille] ?? `Famille sans libellé (${famille})`;
const nombre = (n: number | null): string =>
  n === null ? "indisponible" : new Intl.NumberFormat("fr-FR").format(n);

/** Adresses « voulues » : celles dont on connaît l'attente (tout sauf « à classer »). */
const voulues = (l: LigneFamilleInventaire): number =>
  Object.entries(l.parEtatAttendu).reduce((s, [etat, n]) => (etat === "a_classer" ? s : s + n), 0);

const dateFr = (jour: string): string =>
  `${jour.slice(8, 10)}/${jour.slice(5, 7)}/${jour.slice(0, 4)}`;

const CAUSES: Readonly<Record<string, string>> = {
  retrait_base: "Page retirée en base",
  interrupteur: "Interrupteur (anglais désactivé)",
  noindex: "Page passée en noindex",
  departement_sans_contenu: "Département sans collaborateur ni contenu (voulu)",
  inconnue: "Cause inconnue",
};

/** Date du dernier plan sain relevé + signal si le registre plein a laissé des sorties non inscrites. */
function ReleveSain({ sorties }: { readonly sorties: VueSortiesPlan }) {
  return (
    <>
      {sorties.dernierJour ? (
        <p className="text-sm">Dernier relevé sain : {dateFr(sorties.dernierJour)}</p>
      ) : null}
      {sorties.ignorees > 0 ? (
        <p className="text-sm">
          Le registre est plein : {nombre(sorties.ignorees)} sorties du dernier jour ne sont pas
          listées (elles sont comptées dans le nombre du jour).
        </p>
      ) : null}
    </>
  );
}

function SortiesDuPlan({ sorties }: { readonly sorties: VueSortiesPlan | null | undefined }) {
  if (sorties === undefined) return null;
  return (
    <section aria-labelledby="expl-sorties" className="space-y-2">
      <h2 id="expl-sorties" className="text-base font-semibold">
        Sorties du plan
      </h2>
      {sorties === null ? (
        <p className="text-sm">
          Aucune sortie relevée pour l&apos;instant (le registre n&apos;a pas encore passé, ou
          n&apos;a pas pu être lu). Ce n&apos;est pas un zéro.
        </p>
      ) : sorties.total === 0 ? (
        <>
          <p className="text-sm">Aucune adresse n&apos;est sortie du plan du site.</p>
          <ReleveSain sorties={sorties} />
        </>
      ) : (
        <>
          <ReleveSain sorties={sorties} />
          <p className="text-sm">
            {nombre(sorties.total)}{" "}
            {sorties.total > 1 ? "adresses sont sorties" : "adresse est sortie"} du plan du site ;
            la cause indiquée est présumée, jamais une certitude.
            {sorties.tronquee
              ? ` Les ${nombre(sorties.lignes.length)} plus récentes sont listées.`
              : ""}
          </p>
          <AdminTable
            columns={[
              { key: "a", header: "Adresse", cell: (l: LigneSortieAffichee) => l.adresse },
              {
                key: "d",
                header: "Sortie le",
                cell: (l: LigneSortieAffichee) => dateFr(l.sortieLe),
              },
              {
                key: "c",
                header: "Cause présumée",
                cell: (l: LigneSortieAffichee) => CAUSES[l.cause] ?? l.cause,
              },
            ]}
            rows={sorties.lignes as LigneSortieAffichee[]}
            getRowId={(l) => l.adresse}
            caption="Adresses sorties du plan du site, avec leur cause présumée"
          />
        </>
      )}
    </section>
  );
}
type LigneSortieAffichee = VueSortiesPlan["lignes"][number];

type EcartAffiche = NonNullable<VueInventaire["ecartPlan"]>;

/** Pages d'entrée en noindex à remettre au plan ; les pages non lues sont dites, jamais un zéro seul. */
export function HubsARemettre({
  liste,
  nonLus,
}: {
  readonly liste: EcartAffiche["aRemettre"];
  readonly nonLus: EcartAffiche["hubsNonLus"];
}) {
  if (!liste) return <p className="text-sm">À remettre au plan : pas encore mesuré.</p>;
  return (
    <div>
      <p className="text-sm font-semibold">
        À remettre au plan : {nombre(liste.total)}
        {nonLus ? ` (${nombre(nonLus)} page(s) non lue(s))` : ""}
      </p>
      {liste.chemins.length > 0 ? (
        <ul className="list-disc pl-5 text-sm">
          {liste.chemins.slice(0, 20).map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function EcartPlanBaseBloc({ ecart }: { readonly ecart: NonNullable<VueInventaire["ecartPlan"]> }) {
  const listes = [
    { titre: "Hors plan", l: ecart.horsPlan },
    { titre: "Retirées encore au plan", l: ecart.retireesAuPlan },
  ];
  return (
    <section aria-labelledby="expl-ecart" className="space-y-2">
      <h2 id="expl-ecart" className="text-base font-semibold">
        Plan du site et base
      </h2>
      <p className="admin-meta-block">Relevé du {dateFr(ecart.jour)}</p>
      {listes.map(({ titre, l }) => (
        <div key={titre}>
          <p className="text-sm font-semibold">
            {titre} : {nombre(l.total)}
          </p>
          {l.chemins.length > 0 ? (
            <ul className="list-disc pl-5 text-sm">
              {l.chemins.slice(0, 20).map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ))}
      <HubsARemettre liste={ecart.aRemettre} nonLus={ecart.hubsNonLus} />
    </section>
  );
}

export function Exploration({
  inventaire,
  adminPrefix,
  sorties,
}: {
  /** Liste « Sorties du plan » ; `undefined` = non chargée (rien affiché), `null` = illisible. */
  readonly sorties?: VueSortiesPlan | null | undefined;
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
      key: "w",
      header: "En attente de Google",
      align: "right",
      cell: (l) => nombre(l.attente),
    },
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
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <AdminStatCard label="Adresses connues" value={nombre(inventaire.total)} />
        <AdminStatCard label="Suivies par le robot" value={nombre(inventaire.suivies)} />
        <AdminStatCard
          label="Hors de nos pages, déjà contrôlées"
          value={nombre(inventaire.horsListeInspectees)}
        />
        <AdminStatCard
          label="Pages à indexer, en attente de Google"
          value={nombre(inventaire.attenteIndexables)}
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
          En attente : Google n&apos;a pas encore choisi la page (il l&apos;a explorée ou détectée
          sans l&apos;indexer, ou ne la connaît pas). Ce n&apos;est pas une panne. Un écart : Google
          contredit le site (par exemple une page à indexer qu&apos;il tient pour « noindex » ou
          introuvable).
        </p>
      </section>
      {inventaire.ecartPlan ? <EcartPlanBaseBloc ecart={inventaire.ecartPlan} /> : null}
      <SortiesDuPlan sorties={sorties} />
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
