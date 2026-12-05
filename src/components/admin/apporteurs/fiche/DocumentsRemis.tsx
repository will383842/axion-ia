// Fiche apporteur : « Documents remis » — quel document, quelle version, par quel envoi, avec un
// lien « Ouvrir » vers CETTE version. Composant serveur, lecture seule. Le lien n'est rendu que si le
// rôle passerait la garde de la route des documents envoyés (droit « contresigner »).

import { AdminCard } from "@/components/admin/ui";
import type { DocumentRemisDeLaFiche } from "@/features/apporteurs-reseau/documents-annexes-console";

const DATE = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

export function DocumentsRemis({
  documents,
  panne,
  peutOuvrir,
  baseDocuments,
}: {
  documents: readonly DocumentRemisDeLaFiche[];
  panne: boolean;
  peutOuvrir: boolean;
  /** `/fr/<adminPrefix>/apporteurs/documents` */
  baseDocuments: string;
}): React.ReactElement {
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-3)] font-semibold">Documents remis</h2>
      {panne ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          La liste des documents remis est illisible pour l&apos;instant.
        </p>
      ) : documents.length === 0 ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Aucun document n&apos;a encore été remis à cet apporteur.
        </p>
      ) : (
        <ul className="flex flex-col gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
          {documents.map((d) => (
            <li key={`${d.documentId}:${d.sha256}`}>
              <strong>{d.nom}</strong>
              {d.versionNumero !== null ? `, version ${d.versionNumero}` : ""} — {d.quand}, le{" "}
              {DATE.format(d.dernierEnvoi)}{" "}
              {!d.versionRetrouvable ? (
                <span className="text-[color:var(--color-admin-fg-muted)]">
                  (version non conservée)
                </span>
              ) : peutOuvrir ? (
                <a
                  className="underline"
                  href={`${baseDocuments}/${d.documentId}?version=${d.sha256}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Ouvrir
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </AdminCard>
  );
}
