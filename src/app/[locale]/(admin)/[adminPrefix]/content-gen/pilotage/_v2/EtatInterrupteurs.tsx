// Onglet « Santé », administrateurs : ce que le site et le worker voient de chaque interrupteur SEO.
// Composant serveur, LECTURE SEULE, HTML natif (<details>) : aucun bouton, +0 Ko de JavaScript client.

import { AdminBadge, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { formatDateFr } from "@/lib/format-date-fr";
import type {
  EtatInterrupteur,
  LigneInterrupteur,
  ReleveWorker,
  VueInterrupteurs,
} from "@/server/seo-pilotage/interrupteurs/releve";

const ETATS: Record<
  EtatInterrupteur,
  { mot: string; ton: "success" | "neutral" | "warning" } | null
> = {
  allume: { mot: "allumé", ton: "success" },
  eteint: { mot: "éteint", ton: "neutral" },
  inconnu: { mot: "inconnu", ton: "warning" },
  "sans-objet": null,
};

function Etat({ etat }: { readonly etat: EtatInterrupteur }) {
  const e = ETATS[etat];
  if (e === null) return <span className="admin-meta-block">sans objet</span>;
  return <AdminBadge tone={e.ton}>{e.mot}</AdminBadge>;
}

const COLONNES: AdminTableColumn<LigneInterrupteur>[] = [
  {
    key: "i",
    header: "Interrupteur",
    cell: (l) => (
      <>
        <span className="block">{l.libelle}</span>
        <code className="admin-meta-block break-all">{l.nom}</code>
      </>
    ),
  },
  { key: "s", header: "Site", cell: (l) => <Etat etat={l.site} /> },
  { key: "w", header: "Worker", cell: (l) => <Etat etat={l.worker} /> },
];

const version = (sha: string | null): string => (sha === null ? "inconnue" : sha.slice(0, 9));

function phraseReleve(w: ReleveWorker): string {
  if (w.connu) {
    return `Relevé du worker : écrit à son démarrage, le ${formatDateFr(w.ecritLe)}, version ${version(w.shaWorker)}, la même que le site.`;
  }
  if (w.raison === "autre-version") {
    return `Le relevé du worker vient d'une autre version : worker ${version(w.shaWorker)} (démarré le ${formatDateFr(w.ecritLe)}), site ${version(w.shaSite)}. Son état sera connu quand les deux auront la même version.`;
  }
  if (w.raison === "absent") {
    return "Le worker n'a laissé aucun relevé : son suivi Google est éteint, ou il n'a pas redémarré depuis l'ajout de cette carte.";
  }
  return "Le relevé du worker n'a pas pu être lu.";
}

export function EtatInterrupteurs({ vue }: { readonly vue: VueInterrupteurs }) {
  const allumes = (cote: "site" | "worker"): number =>
    vue.lignes.filter((l) => l[cote] === "allume").length;
  return (
    <details className="space-y-3">
      <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">
        Voir les {vue.lignes.length} interrupteurs (allumés : {allumes("site")} sur le site,{" "}
        {vue.worker.connu ? allumes("worker") : "nombre inconnu"} sur le worker)
      </summary>
      <p className="admin-meta-block">{phraseReleve(vue.worker)}</p>
      <p className="admin-meta-block">
        Le worker est le serveur des tâches de fond. « Sans objet » : ce côté ne lit pas cet
        interrupteur. Cette carte ne change rien.
      </p>
      <AdminTable
        columns={COLONNES}
        rows={vue.lignes}
        getRowId={(l) => l.nom}
        caption="État de chaque interrupteur SEO, vu par le site et par le worker"
      />
    </details>
  );
}
