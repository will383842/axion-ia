// Historique des pièces (lecture seule) : toutes les versions, y compris les remplacées.
// Composant sans état serveur : la visionneuse est chargée à la demande par PiecesVerification.

import { LIBELLE_PIECE, type TypePiece } from "@/features/apporteurs-reseau/regles-dossier";

export interface PieceHistoriqueAffichee {
  id: string;
  type: string;
  libelle: string | null;
  statut: "deposee" | "conforme" | "a_retransmettre";
  nomFichier: string;
  deposeeLe: string;
  remplaceeLe: string | null;
  purgee: boolean;
  deposeePar: string | null;
  lienOuvrir: string | null;
}

const STATUT = { deposee: "À vérifier", conforme: "Conforme", a_retransmettre: "À retransmettre" };

export function HistoriquePieces({ pieces: toutes }: { pieces: PieceHistoriqueAffichee[] }) {
  // Les versions courantes sont déjà dans la liste des pièces : on ne garde que les remplacées.
  const pieces = toutes.filter((p) => p.remplaceeLe !== null);
  if (pieces.length === 0) return null;
  return (
    <section aria-label="Historique des pièces" className="mt-[var(--space-admin-3)]">
      <h3 className="mb-[var(--space-admin-2)] font-semibold">Historique des pièces</h3>
      <ul className="flex flex-col gap-[var(--space-admin-2)]">
        {pieces.map((p) => {
          const nom =
            p.type === "autre" && p.libelle
              ? `Autre : ${p.libelle}`
              : (LIBELLE_PIECE[p.type as TypePiece] ?? p.type);
          return (
            <li
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]"
            >
              <span>
                <strong>{nom}</strong> — déposée le {p.deposeeLe}{" "}
                {p.deposeePar ? `par ${p.deposeePar}` : "par l'apporteur"}{" "}
                {p.type === "photo" ? "" : ` — ${STATUT[p.statut]}`}
                {` — remplacée le ${p.remplaceeLe}`}
              </span>
              {p.purgee ? (
                <span className="text-[color:var(--color-admin-fg-muted)]">Fichier effacé</span>
              ) : p.lienOuvrir === null ? null : (
                <a
                  className="admin-button-secondary"
                  href={p.lienOuvrir}
                  target="_blank"
                  rel="noreferrer"
                >
                  Ouvrir
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
