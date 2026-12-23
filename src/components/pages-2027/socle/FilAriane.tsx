import Link from "next/link";
import type { ReactNode } from "react";
import { buildBreadcrumbJsonLd } from "@/lib/seo";
import { JsonLd } from "./JsonLd";

/**
 * Fil d'Ariane visible + BreadcrumbList. Les `href` sont SANS préfixe de locale (ex. `/tarifs`) ; le dernier élément
 * est la page courante (non lié). Page v2027 = français seulement : le préfixe `/fr` est posé ici (`localePrefix: "always"`, sinon une 301 par clic).
 */
export function FilAriane({
  items,
  classe = "p27-fil",
  iconeAccueil,
}: {
  /** `affiche` : le libellé tel qu'on l'ÉCRIT à l'écran (typographie) ; le BreadcrumbList garde `nom`. */
  items: ReadonlyArray<{ nom: string; href: string; affiche?: ReactNode }>;
  /** Classe du `<nav>` : `fil` pour les pages qui reprennent le fil de la maquette (Tarifs). */
  classe?: string;
  /** Pictogramme posé avant le premier libellé (maquette de la Journée IA : la maison). */
  iconeAccueil?: ReactNode;
}) {
  const dernier = items.length - 1;
  return (
    <>
      <nav className={classe} aria-label="Fil d'Ariane">
        <ol>
          {items.map((it, i) => (
            <li key={it.href} aria-current={i === dernier ? "page" : undefined}>
              {i === dernier ? (
                (it.affiche ?? it.nom)
              ) : (
                <Link href={`/fr${it.href === "/" ? "" : it.href}`} prefetch={false}>
                  {i === 0 ? iconeAccueil : null}
                  {it.affiche ?? it.nom}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <JsonLd
        graphe={[
          buildBreadcrumbJsonLd({
            locale: "fr",
            items: items.map((i) => ({ name: i.nom, href: i.href })),
          }),
        ]}
      />
    </>
  );
}
