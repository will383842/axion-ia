/**
 * Console V10 — liste « À traiter » (lot IMP-17). Composant SERVEUR, zéro JavaScript.
 * Une ligne par file : libellé, aide, nombre, lien « Ouvrir » vers la liste filtrée par l'adresse.
 * Une file à zéro reste affichée (« Rien à traiter ») : on voit que le contrôle a eu lieu.
 */
import Link from "next/link";

import {
  CLES_FILES_A_TRAITER,
  FICHES_FILES_A_TRAITER,
  hrefDeFile,
  type CleFileATraiter,
  type CompteursATraiter,
} from "@/server/admin/apporteurs-compteurs-a-traiter";

export function ListeATraiter({
  base,
  compteurs,
  active,
}: {
  /** `/fr/<adminPrefix>` */
  base: string;
  compteurs: CompteursATraiter;
  /** La file nommée par `?file=`, mise en avant. */
  active: CleFileATraiter | null;
}): React.ReactElement {
  return (
    <ul className="flex flex-col gap-[var(--space-admin-3)]">
      {CLES_FILES_A_TRAITER.map((cle) => {
        const fiche = FICHES_FILES_A_TRAITER[cle];
        const n = compteurs[cle].compte;
        return (
          <li
            key={cle}
            aria-current={active === cle ? "true" : undefined}
            className={`flex min-h-[56px] flex-wrap items-center justify-between gap-3 rounded-[var(--radius-admin-xl)] border bg-[color:var(--color-admin-paper)] p-[var(--space-admin-4)] ${active === cle ? "border-[color:var(--color-admin-accent)]" : "border-[color:var(--color-admin-border)]"}`}
          >
            <div className="min-w-0">
              <p className="font-medium">{fiche.libelle}</p>
              <p className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
                {n === 0 ? "Rien à traiter." : fiche.aide}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-2xl font-semibold tabular-nums" aria-label={`${n} à traiter`}>
                {n}
              </span>
              {cle === "passage-quotidien-en-erreur" ? null : (
                <Link
                  href={hrefDeFile(base, cle)}
                  className="inline-flex min-h-[44px] items-center underline focus-visible:ring-2 focus-visible:ring-[color:var(--color-admin-ring)] focus-visible:outline-none"
                >
                  Ouvrir
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
