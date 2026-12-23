// P-images-1 : bloc « Images et vidéos » de l'onglet Google. Composant serveur, lecture seule, +0 Ko de
// JavaScript client. Une valeur inconnue s'écrit « indisponible », jamais 0.

import { AdminEmptyState, AdminTable } from "@/components/admin/ui";
import {
  NOMS_TYPES,
  type ReleveModification,
  type VueImagesVideos,
  type VueType,
} from "@/server/seo-pilotage/images-videos/lecture";

const nombre = (n: number | null | undefined): string =>
  n === null || n === undefined ? "indisponible" : new Intl.NumberFormat("fr-FR").format(n);
const dateFr = (jour: string | null): string =>
  jour === null ? "indisponible" : `${jour.slice(8, 10)}/${jour.slice(5, 7)}/${jour.slice(0, 4)}`;

export function ImagesVideos({ donnees }: { readonly donnees: VueImagesVideos | null }) {
  if (donnees === null) {
    return (
      <AdminEmptyState
        title="Images et vidéos indisponibles"
        description="Les relevés par type de recherche n'ont pas pu être lus. Ce n'est pas un zéro."
      />
    );
  }
  return (
    <div className="space-y-3">
      <AdminTable
        columns={[
          { key: "t", header: "Type de recherche", cell: (v: VueType) => NOMS_TYPES[v.type] },
          { key: "j", header: "Relevé jusqu'au", cell: (v: VueType) => dateFr(v.jusquAu) },
          {
            key: "a",
            header: "Affichages (7 j)",
            align: "right",
            cell: (v: VueType) => nombre(v.courant?.impressions),
          },
          {
            key: "p",
            header: "7 j d'avant",
            align: "right",
            cell: (v: VueType) => nombre(v.precedent?.impressions),
          },
          {
            key: "c",
            header: "Clics (7 j)",
            align: "right",
            cell: (v: VueType) => nombre(v.courant?.clics),
          },
          {
            key: "g",
            header: "Pages affichées (7 j)",
            align: "right",
            cell: (v: VueType) => nombre(v.pagesAvecAffichage),
          },
        ]}
        rows={[...donnees.types]}
        getRowId={(v) => v.type}
        caption="Résultats de Google pour les images, les vidéos, Discover et Lens"
      />
      <p className="admin-meta-block">
        Google ne donne pas le nombre d&apos;images indexées par son interface de données : on
        compte à la place les pages qui ont eu au moins un affichage. « indisponible » : aucun
        relevé (relevé éteint, type refusé par Google, ou pas encore de données).
      </p>
      {donnees.releves.length > 0 ? (
        <AdminTable
          columns={[
            { key: "p", header: "Page modifiée", cell: (r: ReleveModification) => r.chemin },
            { key: "d", header: "Le", cell: (r: ReleveModification) => dateFr(r.jour) },
            { key: "t", header: "Type", cell: (r: ReleveModification) => NOMS_TYPES[r.type] },
            {
              key: "a",
              header: "7 j avant",
              align: "right",
              cell: (r: ReleveModification) => nombre(r.avant),
            },
            {
              key: "q",
              header: "À J+14",
              align: "right",
              cell: (r: ReleveModification) => nombre(r.j14),
            },
            {
              key: "v",
              header: "À J+28",
              align: "right",
              cell: (r: ReleveModification) => nombre(r.j28),
            },
          ]}
          rows={[...donnees.releves]}
          getRowId={(r) => `${r.chemin}|${r.jour}|${r.type}`}
          caption="Affichages autour des modifications appliquées (un constat, pas un verdict)"
        />
      ) : null}
    </div>
  );
}
