// P-gsc-2 : présence dans les fonctions d'IA générative de Google, relevée par l'API Search Console.
// Composant serveur, courbe SVG rendue côté serveur : +0 Ko de JavaScript client. « Indisponible »
// (lecture ou refus de Google) s'écrit en toutes lettres : jamais un zéro à sa place.

import { AdminCard, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { AdminFeu } from "@/components/admin/ui/AdminFeu";
import { AdminCourbe } from "@/components/admin/ui/charts";
import type { LectureIaApi } from "@/server/seo-pilotage/lecture-unique/ia-generative-api";

const TITRE = "Google : présence dans les fonctions d'IA générative (relevé automatique)";
const PAGES_AFFICHEES = 20;
const nombre = (n: number): string => new Intl.NumberFormat("fr-FR").format(n);
const pourcent = (n: number | null): string =>
  n === null
    ? "indisponible"
    : `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n)} %`;
const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

type Ligne = { readonly nom: string; readonly impressions: number; readonly clics: number };

function Indisponible({ raison }: { readonly raison: string }) {
  return (
    <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
      <AdminFeu etat="indisponible" /> {raison} Ce n&apos;est pas un zéro.
    </p>
  );
}

function Tableau({ titre, lignes }: { readonly titre: string; readonly lignes: Ligne[] }) {
  if (lignes.length === 0) return <p className="admin-meta-block">{titre} : aucune ligne.</p>;
  const colonnes: AdminTableColumn<Ligne>[] = [
    { key: "n", header: titre, cell: (l) => <span className="break-all">{l.nom}</span> },
    { key: "i", header: "Affichages", align: "right", cell: (l) => nombre(l.impressions) },
    { key: "c", header: "Clics", align: "right", cell: (l) => nombre(l.clics) },
  ];
  return (
    <AdminTable
      columns={colonnes}
      rows={lignes.slice(0, PAGES_AFFICHEES)}
      getRowId={(l) => l.nom}
      caption={`${titre} dans les réponses d'IA, sur 28 jours`}
    />
  );
}

export function IaGoogleApiBloc({ donnees }: { readonly donnees: LectureIaApi | null }) {
  if (donnees === null || donnees.etat === "vide") {
    return (
      <AdminCard>
        <h3 className="text-base font-semibold">{TITRE}</h3>
        {donnees === null ? (
          <Indisponible raison="La donnée n'a pas pu être lue pour l'instant." />
        ) : (
          <AdminFeu etat="indisponible" libelle="Pas encore de relevé" />
        )}
      </AdminCard>
    );
  }
  const { valeur: v, total } = donnees;
  return (
    <AdminCard>
      <div className="space-y-3">
        <h3 className="text-base font-semibold">{TITRE}</h3>
        <p className="admin-meta-block">
          Du {jourFr(v.debut)} au {jourFr(v.fin)}. Ces chiffres sont déjà compris dans les totaux
          Google : ne pas les additionner.
        </p>
        {donnees.perime ? <AdminFeu etat="perime" /> : <AdminFeu etat="ok" />}
        {v.jours.etat === "ok" && total ? (
          <>
            <p className="text-sm">
              <strong>{nombre(total.impressions)}</strong> affichages (
              {pourcent(total.partImpressions)} du total) · <strong>{nombre(total.clics)}</strong>{" "}
              clics ({pourcent(total.partClics)} du total)
            </p>
            <AdminCourbe
              titre="Affichages et clics dans les réponses d'IA, par jour"
              series={[
                { nom: "Affichages", valeurs: v.jours.lignes.map((j) => j.impressions) },
                { nom: "Clics", valeurs: v.jours.lignes.map((j) => j.clics) },
              ]}
              axeSecondaire
              etiquettes={v.jours.lignes.map((j) => jourFr(j.jour))}
              vide="Aucune donnée sur la période."
            />
            {v.jours.lignes.some((j) => j.recent) ? (
              <p className="admin-meta-block">
                Jours à partir du {jourFr(v.jours.lignes.find((j) => j.recent)!.jour)} : récents,
                encore susceptibles de changer.
              </p>
            ) : null}
          </>
        ) : (
          <Indisponible raison={v.jours.etat === "indisponible" ? v.jours.raison : ""} />
        )}
        {v.pages.etat === "ok" ? (
          <Tableau
            titre="Pages citées"
            lignes={v.pages.lignes.map((l) => ({ ...l, nom: l.chemin }))}
          />
        ) : (
          <Indisponible raison={`Pages citées : ${v.pages.raison}`} />
        )}
        {v.requetes.etat === "ok" ? (
          <Tableau
            titre="Requêtes"
            lignes={v.requetes.lignes.map((l) => ({ ...l, nom: l.requete }))}
          />
        ) : (
          <Indisponible raison={`Requêtes : ${v.requetes.raison}`} />
        )}
      </div>
    </AdminCard>
  );
}
