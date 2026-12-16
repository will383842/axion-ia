import Link from "next/link";
import { buildBreadcrumbJsonLd } from "@/lib/seo";
import { JsonLd } from "./JsonLd";

/**
 * Fil d'Ariane visible + BreadcrumbList. Les `href` sont SANS préfixe de locale (ex. `/tarifs`) ; le dernier élément
 * est la page courante (non lié). Page v2027 = français seulement.
 */
export function FilAriane({ items }: { items: ReadonlyArray<{ nom: string; href: string }> }) {
  const dernier = items.length - 1;
  return (
    <>
      <nav className="p27-fil" aria-label="Fil d'Ariane">
        <ol>
          {items.map((it, i) => (
            <li key={it.href} aria-current={i === dernier ? "page" : undefined}>
              {i === dernier ? it.nom : <Link href={it.href}>{it.nom}</Link>}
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
