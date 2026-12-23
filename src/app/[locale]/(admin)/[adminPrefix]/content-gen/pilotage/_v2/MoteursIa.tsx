// Onglet « Moteurs IA » du pilotage SEO & IA : facilité de chaque page à être citée par une IA
// (score de citabilité P12, lot 9). LECTURE SEULE. Une valeur inconnue s'écrit « indisponible ».

import { AdminCard, AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { prisma } from "@/lib/prisma";
import {
  FENETRE_JOURS,
  N_MIN_PAGES,
  type Etalonnage,
  type EtalonnageCritere,
} from "@/server/seo-pilotage/citabilite/etalonnage";
import { lireNotesCitabilite } from "@/server/seo-pilotage/citabilite/tache";
import type { NoteCitabilite, NotesCitabilite } from "@/server/seo-pilotage/citabilite/tache";

const PENALITES: Readonly<Record<string, string>> = {
  "fait-canon": "Prix ou délai différent du site",
  interdit: "Formulation interdite",
};
const CRITERES: Readonly<Record<string, string>> = {
  structureTitres: "Titres en questions",
  reponseDirecte: "Réponse directe en tête",
  passagesAutonomes: "Paragraphes autonomes",
  chiffresSources: "Chiffres sourcés",
  dateVisible: "Date visible et récente",
  jsonLd: "Données structurées",
  faq: "FAQ",
  structureListes: "Listes ou tableaux",
  indexable: "Page indexable",
  liensInternes: "Liens internes",
  markdown: "Version Markdown",
};
const nombre = (r: number): string => r.toFixed(2).replace(".", ",");
const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Rapport : critères comparés aux citations relevées par le panel. Ne retire rien. */
function RapportEtalonnage({ etalonnage }: { readonly etalonnage: Etalonnage }) {
  const effectif = `${etalonnage.pagesCitees} page(s) citée(s) sur ${etalonnage.pages}`;
  if (etalonnage.etat === "insuffisant") {
    return (
      <AdminCard>
        <p className="text-sm">
          Effet de chaque critère sur les citations : <strong>pas assez de données</strong> (
          {effectif} ; il en faut au moins {N_MIN_PAGES} citées et {N_MIN_PAGES} non citées). Aucune
          conclusion.
        </p>
        {etalonnage.phraseRapport ? (
          <p className="admin-meta-block">Pour le rapport mensuel : {etalonnage.phraseRapport}</p>
        ) : null}
      </AdminCard>
    );
  }
  const VERDICTS: Readonly<Record<string, string>> = {
    effet: "Lié aux citations",
    sans_effet: "Sans effet mesuré",
    effet_negatif: "Lié à moins de citations",
    indetermine: "Indéterminé (aucune page à comparer)",
  };
  const colonnes: AdminTableColumn<EtalonnageCritere>[] = [
    { key: "critere", header: "Critère", cell: (c) => CRITERES[c.id] ?? c.id },
    {
      key: "r",
      header: "Corrélation (95 %)",
      align: "right",
      cell: (c) =>
        c.r === null || c.bas === null || c.haut === null
          ? "—"
          : `${nombre(c.r)} (${nombre(c.bas)} à ${nombre(c.haut)})`,
    },
    { key: "verdict", header: "Verdict", cell: (c) => VERDICTS[c.verdict] ?? c.verdict },
  ];
  return (
    <div className="space-y-2">
      <p className="admin-meta-block">
        Comparaison avec le panel IA des {FENETRE_JOURS} derniers jours ({effectif}). Une
        corrélation n&apos;est pas une preuve de cause. Un critère sans effet est seulement signalé
        : rien n&apos;est retiré de la note automatiquement.
      </p>
      {etalonnage.phraseRapport ? (
        <p className="text-sm">Pour le rapport mensuel : {etalonnage.phraseRapport}</p>
      ) : null}
      <AdminTable
        columns={colonnes}
        rows={[...etalonnage.criteres]}
        getRowId={(c) => c.id}
        caption="Effet de chaque critère sur les citations observées"
      />
    </div>
  );
}

export function TableauCitabilite({ notes }: { readonly notes: NotesCitabilite | null }) {
  if (notes === null) {
    return (
      <AdminCard>
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          Facilité à être citée par une IA : <strong>indisponible</strong> pour l&apos;instant. Ce
          n&apos;est pas un zéro : le calcul hebdomadaire n&apos;a rien enregistré (il est éteint
          tant que le réglage n&apos;est pas activé sur le serveur).
        </p>
      </AdminCard>
    );
  }
  if (notes.pages.length === 0) {
    return <AdminEmptyState title="Aucune page notée" description="Le dernier calcul est vide." />;
  }
  const lignes = [...notes.pages].sort(
    (a, b) => a.score - b.score || a.chemin.localeCompare(b.chemin),
  );
  const colonnes: AdminTableColumn<NoteCitabilite>[] = [
    { key: "page", header: "Page", cell: (l) => l.chemin },
    {
      key: "note",
      header: "Note sur 100",
      align: "right",
      cell: (l) => <strong>{l.score}</strong>,
    },
    {
      key: "pen",
      header: "À corriger en priorité",
      cell: (l) =>
        l.penalites.length ? l.penalites.map((p) => PENALITES[p] ?? p).join(", ") : "—",
    },
  ];
  return (
    <div className="space-y-2">
      <p className="admin-meta-block">
        Calcul du {jourFr(notes.semaine)} · {notes.pages.length} pages · note moyenne{" "}
        {notes.moyenne ?? "indisponible"}. Les pages les moins bien notées sont en tête : la note
        sert à choisir quoi retravailler, elle ne modifie rien sur le site.
      </p>
      <AdminTable
        columns={colonnes}
        rows={lignes}
        getRowId={(l) => l.chemin}
        caption="Facilité à être citée par une IA, par page"
      />
      {notes.etalonnage ? <RapportEtalonnage etalonnage={notes.etalonnage} /> : null}
    </div>
  );
}

/** Composant serveur : lit les notes enregistrées. Une panne de lecture s'affiche « indisponible ». */
export async function MoteursIa() {
  let notes: NotesCitabilite | null = null;
  try {
    notes = await lireNotesCitabilite(prisma);
  } catch {
    notes = null;
  }
  return <TableauCitabilite notes={notes} />;
}
