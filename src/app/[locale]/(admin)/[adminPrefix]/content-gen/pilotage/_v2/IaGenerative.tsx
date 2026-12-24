// Onglet « IA et Bing » : ce que Google (« IA générative », Search Console) et Bing (« AI Performance »)
// disent de la présence du site dans leurs réponses d'IA. Ces blocs lisent un fichier
// déposé à la main, une fois par mois. Composants serveur, courbes SVG rendues côté serveur.
// Rien déposé = « pas encore de dépôt » ; dépôt ancien = « périmé » ; illisible = « indisponible » :
// jamais un zéro.

import { AdminCard, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { AdminFeu } from "@/components/admin/ui/AdminFeu";
import { AdminCourbe } from "@/components/admin/ui/charts";
import { deposerIaGenerative } from "@/server/actions/content-gen/pilotage-ia-generative";
import { TAILLE_MAX_OCTETS } from "@/server/seo-pilotage/ia-generative/lecture-csv";
import type { LectureIa } from "@/server/seo-pilotage/lecture-unique/ia-generative";
import { ChampFichierBorne } from "./ChampFichierBorne";

const nombre = (n: number | null): string =>
  n === null ? "—" : new Intl.NumberFormat("fr-FR").format(n);
const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

interface Props {
  readonly source: "google" | "bing";
  readonly donnees: LectureIa | null;
  /** Le dépôt est réservé aux administrateurs. */
  readonly peutDeposer: boolean;
}

const TITRES = {
  google: "Google : réponses générées par l'IA",
  bing: "Bing : citations dans les réponses d'IA (AI Performance)",
} as const;
const AIDE = {
  google:
    "Rapport « IA générative » de la Search Console : exporter le fichier CSV, puis le déposer ici. Simple contrôle : le relevé automatique est dans le bloc au-dessus.",
  bing: "Rapport « AI Performance » de Bing Webmaster Tools : télécharger le fichier CSV, puis le déposer ici. Les phrases de recherche éventuelles du fichier sont ignorées et jamais conservées.",
} as const;

export function IaGenerativeBloc({ source, donnees, peutDeposer }: Props) {
  const titre = TITRES[source];
  const mesure = source === "google" ? "clics" : "citations";
  const formulaire = peutDeposer ? (
    <form action={deposerIaGenerative} className="space-y-2">
      <input type="hidden" name="source" value={source} />
      <div className="text-sm">
        <label className="block" htmlFor={`ia-fichier-${source}`}>
          Fichier CSV
        </label>
        <ChampFichierBorne
          id={`ia-fichier-${source}`}
          name="fichier"
          maxOctets={TAILLE_MAX_OCTETS}
          accept=".csv,text/csv,text/plain"
          required
          className="block w-full text-sm"
        />
      </div>
      <button
        type="submit"
        className="rounded bg-[color:var(--color-admin-accent)] px-3 py-1 text-sm font-semibold text-white"
      >
        Déposer le fichier
      </button>
    </form>
  ) : (
    <p className="admin-meta-block">Le dépôt est réservé aux administrateurs.</p>
  );
  if (donnees === null) {
    return (
      <AdminCard>
        <h3 className="text-base font-semibold">{titre}</h3>
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          <AdminFeu etat="indisponible" /> La donnée n&apos;a pas pu être lue pour l&apos;instant.
          Ce n&apos;est pas un zéro.
        </p>
        {formulaire}
      </AdminCard>
    );
  }
  if (donnees.etat === "vide") {
    return (
      <AdminCard>
        <div className="space-y-3">
          <h3 className="text-base font-semibold">{titre}</h3>
          <p className="admin-meta-block">{AIDE[source]}</p>
          <AdminFeu etat="indisponible" libelle="Pas encore de dépôt" />
          {formulaire}
        </div>
      </AdminCard>
    );
  }
  const i = donnees.import;
  const colonnes: AdminTableColumn<(typeof i.pages)[number]>[] = [
    { key: "page", header: "Page", cell: (l) => <span className="break-all">{l.page}</span> },
    ...(source === "google"
      ? ([
          { key: "c", header: "Clics", align: "right", cell: (l) => nombre(l.clics) },
          { key: "i", header: "Affichages", align: "right", cell: (l) => nombre(l.impressions) },
        ] as AdminTableColumn<(typeof i.pages)[number]>[])
      : ([
          { key: "ci", header: "Citations", align: "right", cell: (l) => nombre(l.citations) },
        ] as AdminTableColumn<(typeof i.pages)[number]>[])),
  ];
  const valeurs = i.parJour.map((p) => (source === "google" ? p.clics : p.citations) ?? Number.NaN);
  return (
    <AdminCard>
      <div className="space-y-3">
        <h3 className="text-base font-semibold">{titre}</h3>
        <p className="admin-meta-block">{AIDE[source]}</p>
        <p className="admin-meta-block">
          Déposé le {jourFr(i.importeLe)}
          {i.debut && i.fin ? ` · période du ${jourFr(i.debut)} au ${jourFr(i.fin)}` : ""} ·{" "}
          {nombre(i.nbLignes)} lignes lues
          {i.nbRefusees > 0 ? `, ${nombre(i.nbRefusees)} refusées` : ""}.
        </p>
        {donnees.perime ? (
          <AdminFeu etat="perime" libelle="Dépôt périmé : à renouveler" />
        ) : (
          <AdminFeu etat="ok" />
        )}
        <p className="text-sm">
          {source === "google" ? (
            <>
              Total : <strong>{nombre(i.total.clics)}</strong> clics ·{" "}
              <strong>{nombre(i.total.impressions)}</strong> affichages
            </>
          ) : (
            <>
              Total : <strong>{nombre(i.total.citations)}</strong> citations
            </>
          )}
        </p>
        {i.parJour.length > 0 ? (
          <AdminCourbe
            titre={`${titre} : ${mesure} par jour`}
            series={[{ nom: mesure === "clics" ? "Clics" : "Citations", valeurs }]}
            etiquettes={i.parJour.map((p) => jourFr(p.jour).slice(0, 5))}
            vide="Aucune donnée par jour dans ce fichier."
          />
        ) : (
          <p className="admin-meta-block">Ce fichier n&apos;a pas de colonne de date.</p>
        )}
        {i.pages.length > 0 ? (
          <AdminTable
            columns={colonnes}
            rows={[...i.pages]}
            getRowId={(l) => l.page}
            caption={`Pages en tête (${titre})`}
          />
        ) : (
          <p className="admin-meta-block">Ce fichier n&apos;a pas de colonne de page.</p>
        )}
        {formulaire}
      </div>
    </AdminCard>
  );
}
