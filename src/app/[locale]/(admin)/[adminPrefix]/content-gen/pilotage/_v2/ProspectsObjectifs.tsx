// Onglet « Prospects » : carte « Prospects » (G1). Pour chaque objectif suivi dans Plausible : combien de
// visiteurs l'ont atteint en 28 jours, par canal, et quelles pages d'arrivée les amènent.
// Composant serveur (+0 Ko de JavaScript client). Source : relevé quotidien des « sources du site » ;
// une panne ou un relevé absent s'écrit « indisponible », jamais zéro ; un relevé ancien est « périmé ».

import { AdminCard, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { AdminFeu } from "@/components/admin/ui/AdminFeu";
import { AdminCourbe } from "@/components/admin/ui/charts";
import type {
  ObjectifProspects,
  ProspectsObjectifs,
} from "@/server/seo-pilotage/lecture-unique/prospects-objectifs";

const nombre = (n: number): string => new Intl.NumberFormat("fr-FR").format(n);

const MOTIFS: Readonly<Record<string, string>> = {
  plausible_non_configure: "La mesure d'audience n'est pas reliée à la console.",
  objectifs_non_configures:
    "Aucun objectif n'est suivi : renseigner la liste des objectifs (variable PLAUSIBLE_GOALS, séparés par des virgules).",
  objectifs_non_releves:
    "Le relevé des objectifs est éteint (variable PROSPECTS_OBJECTIFS_ENABLED) ou n'a pas encore tourné.",
  instantane_absent: "Aucun relevé des sources du site n'a encore été fait.",
  plausible_injoignable: "La mesure d'audience n'a pas répondu au dernier relevé.",
};

function ObjectifBloc({ o }: { readonly o: ObjectifProspects }) {
  const colonnes: AdminTableColumn<ObjectifProspects["pages"][number]>[] = [
    {
      key: "page",
      header: "Page d'arrivée",
      cell: (l) => <span className="break-all">{l.page}</span>,
    },
    { key: "n", header: "Visiteurs", align: "right", cell: (l) => nombre(l.conversions) },
    { key: "g", header: "Google", align: "right", cell: (l) => nombre(l.google) },
    { key: "b", header: "Bing", align: "right", cell: (l) => nombre(l.bing) },
    { key: "ia", header: "IA", align: "right", cell: (l) => nombre(l.ia) },
    { key: "d", header: "Direct", align: "right", cell: (l) => nombre(l.direct) },
    { key: "a", header: "Autres", align: "right", cell: (l) => nombre(l.autres) },
  ];
  return (
    <div className="space-y-3">
      <h4 className="text-sm font-semibold">{o.objectif}</h4>
      <p className="admin-meta-block">
        <strong>{nombre(o.total)}</strong> visiteurs en 28 jours · Google {nombre(o.google)} · Bing{" "}
        {nombre(o.bing)} · IA {nombre(o.ia)} · direct {nombre(o.direct)} · autres {nombre(o.autres)}
      </p>
      {o.parJour ? (
        <AdminCourbe
          titre={`${o.objectif} : visiteurs par jour`}
          series={[{ nom: "Visiteurs", valeurs: [...o.parJour] }]}
          etiquettes={o.parJour.map((_, i) => `J${i + 1}`)}
          vide="Aucun visiteur sur la période."
        />
      ) : (
        <p className="admin-meta-block">Série par jour indisponible (pas un zéro).</p>
      )}
      {o.pages.length > 0 ? (
        <AdminTable
          columns={colonnes}
          rows={[...o.pages]}
          getRowId={(l) => `${l.page}|${l.objectif}`}
          caption={`Pages d'arrivée de l'objectif « ${o.objectif} »`}
        />
      ) : (
        <p className="admin-meta-block">Aucune page d&apos;arrivée sur la période.</p>
      )}
    </div>
  );
}

export function ProspectsObjectifsBloc({
  donnees,
}: {
  readonly donnees: ProspectsObjectifs | null;
}) {
  const titre = "Prospects par page d'arrivée et par objectif";
  if (donnees === null) {
    return (
      <AdminCard>
        <h3 className="text-base font-semibold">{titre}</h3>
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          <AdminFeu etat="indisponible" /> La donnée n&apos;a pas pu être lue pour l&apos;instant.
          Ce n&apos;est pas un zéro.
        </p>
      </AdminCard>
    );
  }
  if (donnees.etat === "indisponible") {
    return (
      <AdminCard>
        <h3 className="text-base font-semibold">{titre}</h3>
        <p className="admin-meta-block">
          <AdminFeu etat="indisponible" /> {MOTIFS[donnees.raison] ?? "Donnée indisponible."}
        </p>
      </AdminCard>
    );
  }
  return (
    <AdminCard>
      <div className="space-y-4">
        <h3 className="text-base font-semibold">{titre}</h3>
        <p className="admin-meta-block">
          Visiteurs ayant atteint chaque objectif en 28 jours, selon la page par laquelle ils sont
          arrivés et leur origine. Mis à jour le{" "}
          {donnees.calculeLe
            ? new Date(donnees.calculeLe).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })
            : "(date inconnue)"}
          .
        </p>
        {donnees.perime ? <AdminFeu etat="perime" /> : <AdminFeu etat="ok" />}
        {donnees.tronque ? (
          <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
            Relevé tronqué : la limite de lignes est atteinte, les pages les moins fréquentées
            peuvent manquer.
          </p>
        ) : null}
        {donnees.objectifs.map((o) => (
          <ObjectifBloc key={o.objectif} o={o} />
        ))}
      </div>
    </AdminCard>
  );
}
