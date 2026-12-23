// Onglet « Google » : calendrier des mises à jour de Google superposé à la courbe des clics, et
// lignes « baisse expliquée ». Composant serveur, courbe SVG rendue côté serveur : +0 Ko de
// JavaScript client. Source illisible = « indisponible », jamais un zéro.

import { AdminCard, AdminEmptyState } from "@/components/admin/ui";
import { AdminFeu } from "@/components/admin/ui/AdminFeu";
import { AdminCourbe, type AdminCourbeRepere } from "@/components/admin/ui/charts";
import type { CalendrierGoogle } from "@/server/seo-pilotage/lecture-unique/calendrier-google";

const jourCourt = (iso: string): string => {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
};

/** Repères de la courbe : indices de jours dans la fenêtre (les bornes hors fenêtre sont recadrées). */
export function reperesDeCalendrier(c: CalendrierGoogle): AdminCourbeRepere[] {
  const premier = c.jours[0];
  const dernier = c.jours[c.jours.length - 1];
  if (!premier || !dernier) return [];
  const indice = (j: string): number => {
    if (j <= premier) return 0;
    if (j >= dernier) return c.jours.length - 1;
    return c.jours.indexOf(j);
  };
  return c.evenements.map((e) => ({
    libelle: `${e.libelle} (${jourCourt(e.debut)}${e.fin !== e.debut ? ` – ${jourCourt(e.fin)}` : ""})`,
    debut: indice(e.debut),
    fin: indice(e.fin),
    genre: e.genre,
  }));
}

const GENRES = {
  google: "Mise à jour de Google (bande pleine)",
  site: "Mise en ligne du site (bande en pointillés)",
  indexation: "Ré-indexation demandée (bande en pointillés)",
  incident: "Incident signalé par Google (bande en tirets courts)",
} as const;

export function CalendrierGoogleBloc({ donnees }: { readonly donnees: CalendrierGoogle | null }) {
  if (donnees === null) {
    return (
      <AdminCard>
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          Le calendrier des mises à jour : <strong>indisponible</strong> pour l&apos;instant. Ce
          n&apos;est pas un zéro : la donnée n&apos;a pas pu être lue.
        </p>
      </AdminCard>
    );
  }
  const reperes = reperesDeCalendrier(donnees);
  const genresPresents = (Object.keys(GENRES) as Array<keyof typeof GENRES>).filter((g) =>
    donnees.evenements.some((e) => e.genre === g),
  );
  return (
    <div className="space-y-3">
      <p className="admin-meta-block">
        Clics Google par jour sur les {donnees.jours.length} derniers jours finis, avec les dates
        des mises à jour de Google, des mises en ligne du site et des demandes de ré-indexation. Une
        coïncidence de dates n&apos;est pas une preuve de cause. Liste des mises à jour de Google
        relue le {jourCourt(donnees.listeVerifieeLe)} : une mise à jour plus récente peut manquer.
      </p>
      {donnees.incomplet ? (
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          <AdminFeu etat="indisponible" /> Une partie des repères (changements publiés ou envois de
          ré-indexation) n&apos;a pas pu être lue : la courbe est montrée sans eux.
        </p>
      ) : null}
      <AdminCourbe
        titre="Clics Google par jour"
        series={[{ nom: "Clics", valeurs: donnees.clics }]}
        etiquettes={donnees.jours.map(jourCourt)}
        reperes={reperes}
        vide="Aucun chiffre de Google reçu sur la période."
      />
      {genresPresents.length > 0 ? (
        <ul className="admin-meta-block list-disc pl-5">
          {genresPresents.map((g) => (
            <li key={g}>{GENRES[g]}</li>
          ))}
        </ul>
      ) : (
        <p className="admin-meta-block">
          Aucune mise à jour, mise en ligne ni ré-indexation connue sur la période.
        </p>
      )}
      {donnees.baisses.length === 0 ? (
        <AdminEmptyState
          title="Aucune baisse notable"
          description="Aucune semaine n'a perdu 20 % de clics ou plus sur la semaine d'avant."
        />
      ) : (
        <ul className="space-y-2" aria-label="Baisses de clics">
          {donnees.baisses.map((b) => (
            <li key={b.debut} className="text-sm">
              <strong>
                {b.causes.some((c) => c.genre === "google")
                  ? "Baisse qui coïncide avec une mise à jour de Google"
                  : b.causes.length > 0
                    ? "Baisse avec événement voisin"
                    : "Baisse sans cause connue"}
              </strong>
              {" : "}
              {b.phrase}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
