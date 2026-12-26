// Onglet « Exploration » (P-obs-6) : relevé horaire Cloudflare face à la même heure 7 jours plus tôt.
// Composant serveur, LECTURE SEULE, +0 Ko de JavaScript client. Une valeur absente s'écrit
// « indisponible », jamais 0.

import { AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import type { VueHoraire } from "@/server/seo-pilotage/lecture-unique/analytique-horaire";

type Ligne = VueHoraire["lignes"][number];
type Mesure = Ligne["actuel"];

const nombre = (n: number): string => new Intl.NumberFormat("fr-FR").format(n);
const dateHeure = (iso: string): string => {
  const d = new Date(iso);
  // `format` lève sur une date illisible : l'onglet entier tomberait.
  if (Number.isNaN(d.getTime())) return "date inconnue";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
};

const robots = (m: Mesure): string => nombre(Object.values(m.robots).reduce((s, n) => s + n, 0));
const hit = (m: Mesure): string =>
  m.tauxHit === null ? "indisponible" : `${Math.round(m.tauxHit * 100)} %`;

function colonne(
  key: string,
  header: string,
  lire: (m: Mesure) => string,
): AdminTableColumn<Ligne> {
  return {
    key,
    header,
    align: "right",
    cell: (l) => (
      <>
        <strong>{lire(l.actuel)}</strong>
        <span className="admin-meta-block block">
          7 j avant : {l.reference ? lire(l.reference) : "indisponible"}
        </span>
      </>
    ),
  };
}

const COLONNES: AdminTableColumn<Ligne>[] = [
  { key: "h", header: "Heure (Paris)", cell: (l) => dateHeure(l.heure) },
  { key: "o", header: "Hôte", cell: (l) => l.hote },
  colonne("e5", "Erreurs 5xx", (m) => nombre(m.erreurs5xx)),
  colonne("e4", "Erreurs 404", (m) => nombre(m.erreurs404)),
  colonne("c", "Taux de HIT", hit),
  colonne("r", "Passages de robots", robots),
];

export function AnalytiqueHoraire({
  vue,
}: {
  /** `undefined` = non chargé (rien affiché), `null` = illisible ou jamais écrit. */
  readonly vue: VueHoraire | null | undefined;
}) {
  if (vue === undefined) return null;
  return (
    <section aria-labelledby="expl-horaire" className="space-y-2">
      <h2 id="expl-horaire" className="text-base font-semibold">
        Heure par heure (Cloudflare)
      </h2>
      {vue === null ? (
        <p className="text-sm">
          Relevé indisponible : la lecture horaire est éteinte, n&apos;a pas encore passé ou
          n&apos;a pas pu être lue. Ce n&apos;est pas un zéro.
        </p>
      ) : (
        <>
          <p className="admin-meta-block">
            Dernière lecture réussie :{" "}
            {vue.dernierSuccesLe ? dateHeure(vue.dernierSuccesLe) : "indisponible"}.
            {vue.raison ? ` ${vue.raison}` : ""} Les nombres sont des estimations ; les robots sont
            déclarés, non vérifiés.
          </p>
          {vue.lignes.length === 0 ? (
            <p className="text-sm">Aucune heure à montrer : relevé indisponible.</p>
          ) : (
            <AdminTable
              columns={COLONNES}
              rows={[...vue.lignes]}
              getRowId={(l) => `${l.heure} ${l.hote}`}
              caption="24 dernières heures relevées, comparées à la même heure 7 jours plus tôt"
            />
          )}
        </>
      )}
    </section>
  );
}
