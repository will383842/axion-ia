// Onglet « En mesure » (lot 3) : modifications déjà publiées, avec la date et l'échéance de mesure.
// Le bouton « Annuler » (avec confirmation) remet l'ancien texte (refusé si le texte a été retouché depuis).
import { AdminBadge, AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { annulerEnMesureSeo } from "@/server/actions/content-gen/pilotage-decider";
import { LIBELLES_CAUSE } from "@/server/seo-pilotage/diagnostic/recettes";
import type { EnMesureEcran } from "@/server/seo-pilotage/ecran/decisions";
import { ConfirmerAction } from "./ConfirmerAction";
import { jourFr, libelleChamp } from "./Propositions";

/** Libellés des codes connus ; un code nouveau s'affiche tel quel. */
const LIBELLES: Readonly<Record<string, string>> = {
  // Causes du registre des recettes.
  ...LIBELLES_CAUSE,
  titre_meta: "Réécriture du titre ou de la description",
  retirer_du_plan: "Retrait du plan du site",
  amelioration: "Amélioration",
  neutre: "Sans effet",
  degradation_unique: "Baisse à confirmer",
  degradation_confirmee: "Dégradation confirmée",
  non_concluant: "Non concluant",
  non_reexploree: "Pas revue par Google",
  efficace: "Efficace",
  sans_effet: "Sans effet",
  nuisible: "Nuisible",
  indetermine: "Indéterminé",
  perturbe: "Perturbé par un événement extérieur",
  inconnu: "Inconnu",
};
const libelleCode = (c: string | null): string => (c ? (LIBELLES[c] ?? c) : "Inconnu");

function Page({ l }: { readonly l: EnMesureEcran }) {
  if (l.titre === null) return <>{l.page}</>;
  return (
    <>
      <span className="block font-semibold">{l.titre}</span>
      <span className="block break-all">{l.page}</span>
    </>
  );
}

function Annuler({ l }: { readonly l: EnMesureEcran }) {
  if (!l.annulable) return <span>—</span>;
  return (
    <ConfirmerAction
      libelle="Annuler"
      question="Remettre l'ancien texte sur le site maintenant ?"
      confirmer="Oui, remettre l'ancien texte"
      action={annulerEnMesureSeo}
      champs={{ modificationId: l.id }}
    />
  );
}

export function EnMesure({ lignes }: { readonly lignes: EnMesureEcran[] | null }) {
  if (lignes === null) {
    return (
      <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
        Les modifications en mesure : <strong>indisponible</strong> pour l&apos;instant. Ce
        n&apos;est pas un zéro : la liste n&apos;a pas pu être lue.
      </p>
    );
  }
  if (lignes.length === 0) {
    return (
      <AdminEmptyState
        title="Aucune modification en mesure"
        description="Les textes publiés après validation apparaîtront ici jusqu'à la fin de leur mesure."
      />
    );
  }
  const colonnes: AdminTableColumn<EnMesureEcran>[] = [
    { key: "page", header: "Page", cell: (l) => <Page l={l} /> },
    { key: "champ", header: "Champ", cell: (l) => libelleChamp(l.champ) },
    { key: "date", header: "Publiée le", cell: (l) => jourFr(l.appliqueeLe) },
    { key: "ech", header: "Fin de la mesure", cell: (l) => jourFr(l.echeance) },
    {
      key: "etat",
      header: "État",
      cell: (l) =>
        l.etat === "mesuree" ? (
          <AdminBadge tone="success">Mesurée</AdminBadge>
        ) : (
          <AdminBadge tone="info">En mesure</AdminBadge>
        ),
    },
    { key: "recette", header: "Recette", cell: (l) => libelleCode(l.recette) },
    { key: "verdict", header: "Verdict", cell: (l) => libelleCode(l.verdict) },
    {
      key: "actions",
      header: "Décision",
      cell: (l) => <Annuler l={l} />,
    },
  ];
  return (
    <div className="space-y-2">
      <p className="admin-meta-block">
        La mesure compare la page à des pages témoins, 21 puis 28 jours après la publication.
      </p>
      <div className="hidden md:block">
        <AdminTable
          columns={colonnes}
          rows={lignes}
          getRowId={(l) => l.id}
          caption="Modifications publiées et en cours de mesure"
        />
      </div>
      <ul className="space-y-3 md:hidden" aria-label="Modifications publiées et en cours de mesure">
        {lignes.map((l) => (
          <li key={l.id} className="space-y-1 rounded border p-3 text-sm">
            <div className={l.titre === null ? "font-semibold break-words" : "break-words"}>
              <Page l={l} />
            </div>
            <p>{libelleChamp(l.champ)}</p>
            <p>
              Publiée le {jourFr(l.appliqueeLe)} · fin de la mesure le {jourFr(l.echeance)}
            </p>
            <p>{l.etat === "mesuree" ? "Mesurée" : "En mesure"}</p>
            <p>
              Recette : {libelleCode(l.recette)} · verdict : {libelleCode(l.verdict)}
            </p>
            <Annuler l={l} />
          </li>
        ))}
      </ul>
    </div>
  );
}
