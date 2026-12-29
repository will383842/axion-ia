/**
 * Console V10 — fil d'Ariane : Console › Apporteurs d'affaires › <section> › <page>.
 * Composant sans état, rendu par l'île client `NavigationSectionV10` (page active lue à chaque navigation). Le dernier maillon porte `aria-current="page"`.
 */
import Link from "next/link";

import { hrefDe, type Resolution } from "./sections";

export function FilApporteurs({
  base,
  resolution,
  rubriqueOuverte = true,
}: {
  /** `/fr/<adminPrefix>` */
  base: string;
  resolution: Resolution;
  /** `false` : la page d'accueil de la rubrique est refusée à ce rôle, pas de lien (lot 6-D). */
  rubriqueOuverte?: boolean;
}): React.ReactElement {
  const { section, page } = resolution;
  const premiere = section.pages[0];
  const maillons: Array<{ libelle: string; href?: string | undefined }> = [
    { libelle: "Console", href: base },
    { libelle: "Apporteurs d'affaires", href: rubriqueOuverte ? `${base}/apporteurs` : undefined },
    {
      libelle: section.libelle,
      href: page && premiere && !section.seule ? hrefDe(base, premiere) : undefined,
    },
  ];
  if (page && !section.seule) maillons.push({ libelle: page.libelle });
  const lien = "underline-offset-2 hover:underline";
  return (
    <nav
      aria-label="Fil d'Ariane"
      className="mx-auto w-full max-w-[1280px] px-[var(--space-admin-6)] pt-[var(--space-admin-4)]"
    >
      <ol className="flex flex-wrap items-center gap-x-2 text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
        {maillons.map((m, i) => {
          const dernier = i === maillons.length - 1;
          return (
            <li key={`${m.libelle}-${i}`} className="inline-flex items-center gap-x-2">
              {i > 0 ? <span aria-hidden="true">›</span> : null}
              {dernier || !m.href ? (
                <span
                  aria-current={dernier ? "page" : undefined}
                  className={
                    dernier ? "font-medium text-[color:var(--color-admin-fg-soft)]" : undefined
                  }
                >
                  {m.libelle}
                </span>
              ) : (
                <Link href={m.href} className={lien}>
                  {m.libelle}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
