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
  pageCourante,
  sansJsonLd = false,
}: {
  /** `nomVisible` : libellé affiché quand il diffère de `nom`, qui reste celui du BreadcrumbList. */
  items: ReadonlyArray<{ nom: string; nomVisible?: string; href: string }>;
  /** Classe du `<nav>` : `fil` pour les pages qui reprennent le fil de la maquette (Tarifs). */
  classe?: string;
  /** Pictogramme posé avant le premier libellé (maquette de la Journée IA : la maison). */
  iconeAccueil?: ReactNode;
  /** Page courante SANS adresse publique (page privée) : affichée en dernier, jamais dans le BreadcrumbList ; tous les `items` sont alors des liens. */
  pageCourante?: string;
  /** Aperçu de la console : fil visible seul. */
  sansJsonLd?: boolean;
}) {
  const dernier = pageCourante ? -1 : items.length - 1;
  return (
    <>
      <nav className={classe} aria-label="Fil d'Ariane">
        <ol>
          {items.map((it, i) => (
            <li key={it.href} aria-current={i === dernier ? "page" : undefined}>
              {i === dernier ? (
                (it.nomVisible ?? it.nom)
              ) : (
                <Link href={`/fr${it.href === "/" ? "" : it.href}`} prefetch={false}>
                  {i === 0 ? iconeAccueil : null}
                  {it.nomVisible ?? it.nom}
                </Link>
              )}
            </li>
          ))}
          {pageCourante ? <li aria-current="page">{pageCourante}</li> : null}
        </ol>
      </nav>
      {sansJsonLd ? null : (
        <JsonLd
          graphe={[
            buildBreadcrumbJsonLd({
              locale: "fr",
              items: items.map((i) => ({ name: i.nom, href: i.href })),
            }),
          ]}
        />
      )}
    </>
  );
}
