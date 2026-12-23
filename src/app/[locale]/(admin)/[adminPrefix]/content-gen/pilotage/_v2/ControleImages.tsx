// P-images-2 : onglet « Google », contrôle des images (instantanés `seo:images` et `seo:images-plans`).
// Composant serveur, lecture seule, +0 Ko de JavaScript. « jamais lancé » n'est pas un zéro.
import { AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { InstantaneImages } from "@/server/seo-pilotage/images/tache";

/** ÉTEINT PAR DÉFAUT : sans `SEO_ECRAN_IMAGES_ENABLED="true"` exact, rien n'est lu. */
export function controleImagesAffiche(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_ECRAN_IMAGES_ENABLED"] === "true";
}

interface Ligne {
  readonly defaut: string;
  readonly nombre: number;
}

const dateFr = (iso: string): string =>
  iso.length >= 10 ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "date inconnue";

function Releve({
  titre,
  releve,
}: {
  readonly titre: string;
  readonly releve: { calculeLe: string; parDefaut: Readonly<Record<string, number>> } | null;
}) {
  if (releve === null) {
    return <AdminEmptyState title={titre} description="Contrôle jamais lancé ou illisible." />;
  }
  const lignes: Ligne[] = Object.entries(releve.parDefaut)
    .filter(([, nombre]) => nombre > 0)
    .map(([defaut, nombre]) => ({ defaut, nombre }))
    .sort((a, b) => b.nombre - a.nombre);
  return (
    <div className="space-y-2">
      <p className="admin-meta-block">
        {titre} : dernier contrôle le {dateFr(releve.calculeLe)}.
      </p>
      <AdminTable
        columns={[
          { key: "d", header: "Défaut", cell: (l: Ligne) => l.defaut },
          { key: "n", header: "Nombre", align: "right", cell: (l: Ligne) => l.nombre },
        ]}
        rows={lignes}
        getRowId={(l) => l.defaut}
        caption={titre}
        emptyState={<AdminEmptyState title="Aucun défaut" description="Rien à corriger." />}
      />
    </div>
  );
}

export function ControleImages({
  pages,
  plans,
}: {
  readonly pages: InstantaneImages | null;
  readonly plans: { calculeLe: string; parDefaut: Readonly<Record<string, number>> } | null;
}) {
  return (
    <div className="space-y-4">
      <Releve
        titre="Images des pages"
        releve={pages ? { calculeLe: pages.calculeLe, parDefaut: pages.agregat.parDefaut } : null}
      />
      <Releve titre="Plans d'images" releve={plans} />
    </div>
  );
}
