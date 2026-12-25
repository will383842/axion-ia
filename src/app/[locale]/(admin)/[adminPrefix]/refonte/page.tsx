// « Refonte du site » : état de chaque page du registre `REFONTE.pages` (lecture seule).
// Aucun formulaire, aucune action, aucune lecture en base : un état se change par une PR sur `pages.ts`.
import type { Metadata } from "next";
import Link from "next/link";

import {
  AdminBadge,
  AdminPageHeader,
  AdminPageShell,
  AdminTable,
  type AdminTableColumn,
} from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { ADRESSES_REFONTE, CHASSIS_REFONTE, type AdresseRefonte } from "@/lib/refonte/adresses";
import { REFONTE, type ChoixRefonte, type PageRefonte } from "@/lib/refonte/pages";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Refonte du site",
  robots: { index: false, follow: false },
};

interface Ligne extends AdresseRefonte {
  readonly cle: PageRefonte;
  readonly etat: ChoixRefonte;
}

const LIGNES: ReadonlyArray<Ligne> = (Object.keys(REFONTE.pages) as PageRefonte[]).map((cle) => ({
  cle,
  etat: REFONTE.pages[cle],
  ...ADRESSES_REFONTE[cle],
}));

/** Libellés des autres clés du même groupe : elles doivent garder la même valeur. */
function lieesA(ligne: Ligne): string[] {
  if (!ligne.groupe) return [];
  return LIGNES.filter((l) => l.groupe === ligne.groupe && l.cle !== ligne.cle).map(
    (l) => l.libelle,
  );
}

function Etat({ etat }: { etat: ChoixRefonte }) {
  return (
    <AdminBadge tone={etat === "nouvelle" ? "success" : "neutral"} dot>
      {etat === "nouvelle" ? "Nouvelle" : "Ancienne"}
    </AdminBadge>
  );
}

const COLONNES: ReadonlyArray<AdminTableColumn<Ligne>> = [
  { key: "libelle", header: "Page", cell: (l) => <strong>{l.libelle}</strong> },
  { key: "cle", header: "Clé", cell: (l) => <code data-cle={l.cle}>{l.cle}</code> },
  { key: "etat", header: "État", cell: (l) => <Etat etat={l.etat} /> },
  {
    key: "lien",
    header: "Lien public",
    cell: (l) => (
      <Link
        href={l.chemin}
        prefetch={false}
        target="_blank"
        rel="noopener noreferrer"
        className="underline"
      >
        {l.chemin}
        <span className="sr-only"> ({l.libelle}, nouvel onglet)</span>
      </Link>
    ),
  },
  {
    key: "remarque",
    header: "Remarque",
    cell: (l) => {
      const liees = lieesA(l);
      return (
        <div className="flex flex-col items-start gap-1">
          {l.modifiable ? null : <AdminBadge tone="outline">Non modifiable ici</AdminBadge>}
          {liees.length > 0 ? <span>Même état que : {liees.join(", ")}</span> : null}
        </div>
      );
    },
  },
];

export default async function RefontePage({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}): Promise<React.ReactElement> {
  const { adminPrefix } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;

  const nouvelles = LIGNES.filter((l) => l.etat === "nouvelle").length;

  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Refonte du site"
        description="État de chaque page d'Axion-IA.com : ancienne ou nouvelle version. Lecture seule, rien ne se change depuis cet écran."
        meta={
          <strong data-compteur>
            {nouvelles} nouvelles sur {LIGNES.length}
          </strong>
        }
      />
      <ul className="mb-[var(--space-admin-5)] flex flex-wrap gap-[var(--space-admin-5)]">
        {(["header", "footer"] as const).map((cle) => (
          <li key={cle} className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
            <span>{CHASSIS_REFONTE[cle].libelle}</span>
            <Etat etat={REFONTE[cle]} />
            <AdminBadge tone="outline">Non modifiable ici</AdminBadge>
          </li>
        ))}
      </ul>
      <AdminTable
        columns={COLONNES}
        rows={LIGNES}
        getRowId={(l) => l.cle}
        caption="État de chaque page de la refonte"
      />
    </AdminPageShell>
  );
}
