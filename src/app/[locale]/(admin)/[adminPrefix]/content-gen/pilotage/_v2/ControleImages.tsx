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
  readonly releve: {
    calculeLe: string;
    parDefaut: Readonly<Record<string, number>>;
    /** Ce qui a réellement été contrôlé, et son compte : zéro n'est pas « aucun défaut ». */
    portee: string;
    controles: number;
  } | null;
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
        {titre} : dernier contrôle le {dateFr(releve.calculeLe)}, {releve.portee}.
      </p>
      <AdminTable
        columns={[
          { key: "d", header: "Défaut", cell: (l: Ligne) => l.defaut },
          { key: "n", header: "Nombre", align: "right", cell: (l: Ligne) => l.nombre },
        ]}
        rows={lignes}
        getRowId={(l) => l.defaut}
        caption={titre}
        emptyState={
          releve.controles > 0 ? (
            <AdminEmptyState title="Aucun défaut" description="Rien à corriger." />
          ) : (
            <AdminEmptyState title="Rien de contrôlé" description="Impossible de conclure." />
          )
        }
      />
    </div>
  );
}

/** P-images-5 : rapport seulement. Aucune suppression n'est proposée. */
function Doublons({ releve }: { readonly releve: NonNullable<InstantaneImages["doublons"]> }) {
  const titre = "Doublons et images orphelines";
  const coupe = (montres: number, total: number): string =>
    montres < total ? ` (${montres} affiché(s) sur ${total})` : "";
  return (
    <div className="space-y-2">
      <p className="admin-meta-block">
        {titre} : dernier contrôle le {dateFr(releve.calculeLe)}, {releve.fichiers} fichier(s)
        comparé(s).
      </p>
      <AdminTable
        columns={[
          {
            key: "t",
            header: "Type",
            cell: (g: { type: string; chemins: readonly string[] }) =>
              g.type === "exact" ? "Fichiers identiques" : "Images très proches",
          },
          { key: "c", header: "Fichiers", cell: (g) => g.chemins.join(", ") },
        ]}
        rows={[...releve.groupes]}
        getRowId={(g) => `${g.type}:${g.chemins[0]}`}
        caption={`Groupes de doublons${coupe(releve.groupes.length, releve.totalGroupes)}`}
        emptyState={<AdminEmptyState title="Aucun doublon" description="Rien à regrouper." />}
      />
      <AdminTable
        columns={[{ key: "c", header: "Fichier", cell: (c: string) => c }]}
        rows={[...releve.orphelines]}
        getRowId={(c) => c}
        caption={`Orphelines à vérifier à la main${coupe(releve.orphelines.length, releve.totalOrphelines)}`}
        emptyState={
          <AdminEmptyState title="Aucune orpheline" description="Toutes les images sont citées." />
        }
      />
    </div>
  );
}

export function ControleImages({
  pages,
  plans,
}: {
  readonly pages: InstantaneImages | null;
  readonly plans: {
    calculeLe: string;
    parDefaut: Readonly<Record<string, number>>;
    plansPages: number;
    imagesSondees: number;
  } | null;
}) {
  return (
    <div className="space-y-4">
      <Releve
        titre="Images des pages"
        releve={
          pages
            ? {
                calculeLe: pages.calculeLe,
                parDefaut: pages.agregat.parDefaut,
                portee: `${pages.releves.length} page(s) contrôlée(s) sur ${pages.totalPages}`,
                controles: pages.releves.length,
              }
            : null
        }
      />
      <Releve
        titre="Plans d'images"
        releve={
          plans
            ? {
                calculeLe: plans.calculeLe,
                parDefaut: plans.parDefaut,
                portee: `${plans.plansPages} plan(s) de pages lu(s), ${plans.imagesSondees} image(s) sondée(s)`,
                controles: plans.imagesSondees,
              }
            : null
        }
      />
      {pages?.doublons ? <Doublons releve={pages.doublons} /> : null}
    </div>
  );
}
