// Onglet « Équipe SEO » (lot 19) — LECTURE SEULE. Composant serveur, aucune dépendance ajoutée.
// Une valeur inconnue s'écrit « indisponible » ou « non indiqué », jamais 0.

import { AdminBadge, AdminCard, AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { prisma } from "@/lib/prisma";
import {
  lireEquipe,
  type ApiGsc,
  type OngletGscLu,
  type PassageEquipe,
} from "@/server/seo-pilotage/ecran/equipe";

const STATUTS: Readonly<
  Record<ApiGsc, { tone: "success" | "warning" | "destructive"; texte: string }>
> = {
  couvert: { tone: "success", texte: "Couvert" },
  partiel: { tone: "warning", texte: "Couvert en partie" },
  indisponible: { tone: "destructive", texte: "Indisponible" },
};
const MODES: Readonly<Record<string, string>> = {
  cloud: "Routine habituelle",
  actions: "Secours",
};
const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const euros = (n: number): string =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);

export async function EquipeSeo() {
  const equipe = await lireEquipe(prisma);
  if (equipe === null) {
    return (
      <AdminCard>
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          L&apos;état de l&apos;équipe SEO : <strong>indisponible</strong> pour l&apos;instant. Ce
          n&apos;est pas un zéro : la donnée n&apos;a pas pu être lue.
        </p>
      </AdminCard>
    );
  }
  const colonnesOnglets: AdminTableColumn<OngletGscLu>[] = [
    { key: "o", header: "Onglet de la Search Console", cell: (l) => <strong>{l.libelle}</strong> },
    {
      key: "s",
      header: "Lu par le système ?",
      cell: (l) => <AdminBadge tone={STATUTS[l.api].tone}>{STATUTS[l.api].texte}</AdminBadge>,
    },
    { key: "m", header: "Comment on le suit", cell: (l) => l.moyen },
    {
      key: "d",
      header: "Dernière lecture à la main",
      cell: (l) => (l.luLe === null ? "jamais notée" : jourFr(l.luLe)),
    },
  ];
  const colonnesPassages: AdminTableColumn<PassageEquipe>[] = [
    { key: "w", header: "Semaine", cell: (l) => l.semaine },
    { key: "m", header: "Mode", cell: (l) => MODES[l.mode] ?? l.mode },
    { key: "r", header: "Reçu le", cell: (l) => jourFr(l.recuLe) },
    {
      key: "c",
      header: "Chantiers",
      align: "right",
      cell: (l) => (l.nbChantiers === null ? "non indiqué" : String(l.nbChantiers)),
    },
    {
      key: "e",
      header: "Coût",
      align: "right",
      cell: (l) => (l.coutEur === null ? "non indiqué" : euros(l.coutEur)),
    },
  ];
  return (
    <div className="space-y-6">
      <section aria-labelledby="eq-onglets" className="space-y-2">
        <h2 id="eq-onglets" className="text-base font-semibold">
          Les 15 onglets de la Search Console
        </h2>
        <p className="admin-meta-block">
          « Indisponible » veut dire que Google ne fournit pas cet onglet au système : on le suit
          autrement ou à la main. Ce n&apos;est pas un « tout va bien ».
        </p>
        <AdminTable
          columns={colonnesOnglets}
          rows={equipe.onglets}
          getRowId={(l) => l.cle}
          caption="État de chaque onglet de la Search Console"
        />
      </section>
      <section aria-labelledby="eq-passages" className="space-y-2">
        <h2 id="eq-passages" className="text-base font-semibold">
          Derniers passages de l&apos;équipe
        </h2>
        <p className="admin-meta-block">
          Seuls le jour, le mode, le nombre de chantiers et le coût sont montrés. Le détail du
          rapport reste privé.
        </p>
        <AdminTable
          columns={colonnesPassages}
          rows={equipe.rapports}
          getRowId={(l) => `${l.semaine}|${l.mode}`}
          caption="Passages récents de l'équipe SEO"
          emptyState={
            <AdminEmptyState
              title="Aucun passage"
              description="Aucun rapport n'a encore été reçu."
            />
          }
        />
      </section>
    </div>
  );
}
