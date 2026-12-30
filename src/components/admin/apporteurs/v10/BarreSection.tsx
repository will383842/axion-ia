/**
 * Console V10 — barre de section (écran C-01). Composant sans état, rendu par l'île client `NavigationSectionV10` (page active lue à chaque navigation).
 *
 * Onglets soulignés sur une ligne ; « Autres pages » dans un <details> en bout de rangée ;
 * sous 768 px la rangée devient un <details> « Aller à… » qui liste tous les onglets.
 * L'onglet actif porte `aria-current="page"`. Texte 15 px, cibles de 44 px au moins.
 */
import Link from "next/link";

import { hrefDe, type PageBarre, type Resolution } from "./sections";

const LIEN =
  "inline-flex min-h-[44px] items-center whitespace-nowrap border-b-2 px-4 text-[length:var(--text-admin-md)] font-medium focus-visible:ring-2 focus-visible:ring-[color:var(--color-admin-ring)] focus-visible:outline-none";
const ACTIF = `${LIEN} border-[color:var(--color-admin-accent)] text-[color:var(--color-admin-fg-soft)]`;
const REPOS = `${LIEN} border-transparent text-[color:var(--color-admin-fg-muted)] hover:border-[color:var(--color-admin-border-strong)]`;

function Lien({
  base,
  page,
  actif,
  classe,
}: {
  base: string;
  page: PageBarre;
  actif: boolean;
  classe?: string;
}): React.ReactElement {
  const href = hrefDe(base, page);
  const cls = classe ?? (actif ? ACTIF : REPOS);
  // Un téléchargement n'est pas une page de l'application : lien simple, pas de préchargement.
  return page.telechargement ? (
    <a href={href} className={cls}>
      {page.libelle}
    </a>
  ) : (
    <Link href={href} aria-current={actif ? "page" : undefined} className={cls}>
      {page.libelle}
    </Link>
  );
}

export function BarreSection({
  base,
  resolution,
}: {
  /** `/fr/<adminPrefix>` */
  base: string;
  resolution: Resolution;
}): React.ReactElement | null {
  const { section, page } = resolution;
  if (section.seule) return null;
  const toutes = [...section.pages, ...section.autres];
  const ligneMenu =
    "flex min-h-[44px] items-center px-4 text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-soft)]";
  return (
    <nav
      aria-label={`Pages de la section ${section.libelle}`}
      className="mx-auto w-full max-w-[1280px] px-[var(--space-admin-6)] pt-[var(--space-admin-3)]"
    >
      {/* Téléphone : « Aller à… » */}
      <details className="relative md:hidden">
        <summary className="flex min-h-[44px] cursor-pointer items-center rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] px-4 text-[length:var(--text-admin-md)] font-medium">
          Aller à…
        </summary>
        <ul className="mt-1 rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-white py-1 shadow-[var(--shadow-admin-1)]">
          {toutes.map((p) => (
            <li key={`${p.cle}-${p.chemin}`}>
              <Lien
                base={base}
                page={p}
                actif={page === p}
                classe={`${ligneMenu} ${page === p ? "font-semibold" : ""}`}
              />
            </li>
          ))}
        </ul>
      </details>
      {/* Écran large : onglets soulignés */}
      <div className="hidden items-end border-b border-[color:var(--color-admin-border)] md:flex">
        {/* Le 1 px qui recouvre le filet se pose sur la liste : sur ses éléments, il la faisait défiler. */}
        <ul className="-mb-px flex min-w-0 flex-1 items-end overflow-x-auto">
          {section.pages.map((p) => (
            <li key={`${p.cle}-${p.chemin}`}>
              <Lien base={base} page={p} actif={page === p} />
            </li>
          ))}
        </ul>
        {section.autres.length > 0 ? (
          <details className="relative">
            <summary className={`${REPOS} cursor-pointer`}>Autres pages</summary>
            <ul className="absolute right-0 z-10 mt-1 min-w-56 rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-white py-1 shadow-[var(--shadow-admin-1)]">
              {section.autres.map((p) => (
                <li key={`${p.cle}-${p.chemin}`}>
                  <Lien
                    base={base}
                    page={p}
                    actif={page === p}
                    classe={`${ligneMenu} ${page === p ? "font-semibold" : ""}`}
                  />
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
    </nav>
  );
}
