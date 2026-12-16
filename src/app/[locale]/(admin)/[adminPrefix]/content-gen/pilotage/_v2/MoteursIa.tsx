// Onglet « Moteurs IA » du pilotage SEO & IA : facilité de chaque page à être citée par une IA
// (score de citabilité P12, lot 9). LECTURE SEULE. Une valeur inconnue s'écrit « indisponible ».

import { AdminCard, AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { prisma } from "@/lib/prisma";
import { lireNotesCitabilite } from "@/server/seo-pilotage/citabilite/tache";
import type { NoteCitabilite, NotesCitabilite } from "@/server/seo-pilotage/citabilite/tache";

const PENALITES: Readonly<Record<string, string>> = {
  "fait-canon": "Prix ou délai différent du site",
  interdit: "Formulation interdite",
};
const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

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
