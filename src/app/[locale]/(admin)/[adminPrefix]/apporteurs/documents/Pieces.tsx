// Pièces partagées par les deux dessins de la page « Documents envoyés aux apporteurs » :
// le remplacement (mêmes champs, même action) et l'historique des versions.

import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { remplacerDocumentFormulaireAction } from "@/features/apporteurs-reseau/actions-documents-annexes";
import type { lireDocumentsAnnexes } from "@/features/apporteurs-reseau/documents-annexes-console";
import { tailleLisible } from "@/features/apporteurs-reseau/taille-lisible";

export type Document = Awaited<ReturnType<typeof lireDocumentsAnnexes>>[number];

export const ORIGINE = {
  console: "Déposée depuis cette page",
  script: "Déposée par l'équipe technique",
  reprise: "Ancien fichier, repris comme première version",
} as const;

export const DATE = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

export function Remplacement({
  id,
  nom,
  base,
  libelle = "Remplacer",
}: {
  id: string;
  nom: string;
  base: string;
  libelle?: string;
}): React.ReactElement {
  return (
    <form
      action={remplacerDocumentFormulaireAction}
      className="flex flex-wrap items-center gap-[var(--space-admin-2)]"
    >
      <input type="hidden" name="documentId" value={id} />
      <input type="hidden" name="retour" value={base} />
      <input
        type="file"
        name="fichier"
        accept="application/pdf,.pdf"
        required
        aria-label={`Choisir le nouveau PDF pour ${nom}`}
      />
      <BoutonEnvoi className="admin-button-secondary">{libelle}</BoutonEnvoi>
    </form>
  );
}

export function Historique({
  d,
  base,
  adminPrefix,
}: {
  d: Document;
  base: string;
  adminPrefix: string;
}): React.ReactElement | null {
  return d.historique.length > 0 ? (
    <details>
      <summary className="cursor-pointer font-semibold">
        Historique des versions ({d.historique.length})
      </summary>
      <ul className="mt-[var(--space-admin-2)] flex flex-col gap-[var(--space-admin-3)]">
        {d.historique.map((v) => (
          <li key={v.sha256} className="flex flex-col gap-[var(--space-admin-1)]">
            <div className="flex flex-wrap gap-x-[var(--space-admin-3)]">
              <span className="font-semibold">Version {v.numero}</span>
              <span>{DATE.format(v.deposeLe)}</span>
              <span>{tailleLisible(v.taille)}</span>
              <span className="text-[color:var(--color-admin-fg-muted)]">{ORIGINE[v.origine]}</span>
              {v.courante ? <AdminBadge tone="success">En cours</AdminBadge> : null}
              {v.retiree ? <AdminBadge tone="neutral">Retirée</AdminBadge> : null}
              <a
                className="underline"
                href={`${base}/${d.id}?version=${v.sha256}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Télécharger cette version
              </a>
            </div>
            {v.recus.length === 0 ? (
              <span className="text-[color:var(--color-admin-fg-muted)]">
                Aucun apporteur ne l&apos;a encore reçue.
              </span>
            ) : (
              <details>
                <summary className="cursor-pointer">
                  Reçue par {v.recus.length} apporteur{v.recus.length > 1 ? "s" : ""}
                </summary>
                <ul className="ml-[var(--space-admin-4)] list-disc">
                  {v.recus.map((r) => (
                    <li key={r.apporteurId}>
                      <a
                        className="underline"
                        href={`/fr/${adminPrefix}/apporteurs/${r.apporteurId}`}
                      >
                        {r.nom}
                      </a>{" "}
                      : {r.quand}, le {DATE.format(r.dernierEnvoi)}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </li>
        ))}
      </ul>
    </details>
  ) : null;
}
