// C'est le SEUL composant client des pages de catégorie — les cartes qu'il rend
// (`CategoryArticleCard`) n'ont aucun état propre et restent sans JS dédié.
// use-client: filtre instantané (recherche texte + tri) de la liste d'articles d'une catégorie.
"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { CategoryArticleCard } from "@/components/blog/CategoryArticleCard";

export interface CategoryArticleItem {
  readonly slug: string;
  readonly title: string;
  readonly excerpt: string;
  readonly publishedAt: string;
  readonly readingTime: string;
  readonly author?: string;
  readonly route: "blog" | "actualites" | "guides";
  readonly featuredImage: string | null;
  readonly featuredImageAlt: string | null;
  readonly photographerName?: string | null;
  readonly photographerUrl?: string | null;
}

interface Props {
  readonly items: ReadonlyArray<CategoryArticleItem>;
  readonly isFr: boolean;
  readonly locale: "fr" | "en";
}

type SortKey = "recent" | "alpha";

// Motif gardé dans une constante : SWC remplace `/\p{…}/u`, et même `new RegExp("\\p{…}")`,
// par la table Unicode complète (10 ko bruts dans la page). Verrou :
// tests/unit/perf/regexp-unicode-hors-client.spec.ts
const MOTIF_DIACRITIQUE = "\\p{Diacritic}";

// Normalise pour une recherche insensible casse/accents (parité BlogSearch).
function normalize(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(new RegExp(MOTIF_DIACRITIQUE, "gu"), "");
}

const focusClasses =
  "focus-visible:border-terracotta focus-visible:ring-terracotta/30 focus-visible:outline-none focus-visible:ring-2";

export function CategoryArticlesFilter({ items, isFr, locale }: Props) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("recent");

  const filtered = useMemo(() => {
    const nq = normalize(query.trim());
    const base = nq
      ? items.filter((it) => normalize(`${it.title} ${it.excerpt}`).includes(nq))
      : items;
    if (sort === "alpha") {
      return [...base].sort((a, b) => a.title.localeCompare(b.title, isFr ? "fr" : "en"));
    }
    // "recent" = ordre fourni (DB content-gen le plus récent d'abord, puis FS).
    return base;
  }, [items, query, sort, isFr]);

  const total = items.length;
  const shown = filtered.length;

  return (
    <div>
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <label className="relative block w-full sm:max-w-xs">
          <Search
            aria-hidden="true"
            className="text-fg-muted pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
            strokeWidth={2}
          />
          <span className="sr-only">{isFr ? "Rechercher un article" : "Search an article"}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isFr ? "Rechercher dans cette catégorie…" : "Search this category…"}
            className={`border-border-field bg-paper text-fg placeholder:text-fg-muted w-full rounded-lg border py-3 pr-3 pl-9 text-base transition ${focusClasses}`}
          />
        </label>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-fg-muted text-sm tabular-nums" aria-live="polite">
            {query
              ? `${shown} / ${total} ${isFr ? "articles" : "articles"}`
              : `${total} ${isFr ? "articles" : "articles"}`}
          </span>
          <label className="text-fg-muted inline-flex items-center gap-2 text-sm">
            <span className="sr-only sm:not-sr-only">{isFr ? "Trier" : "Sort"}</span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className={`border-border-field bg-paper text-fg rounded-lg border px-3 py-2.5 text-base transition ${focusClasses}`}
            >
              <option value="recent">{isFr ? "Plus récents" : "Most recent"}</option>
              <option value="alpha">{isFr ? "A → Z" : "A → Z"}</option>
            </select>
          </label>
        </div>
      </div>

      {shown > 0 ? (
        <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <li key={p.slug}>
              <CategoryArticleCard
                href={`/${p.route}/${p.slug}`}
                title={p.title}
                excerpt={p.excerpt}
                publishedAt={p.publishedAt}
                readingTime={p.readingTime}
                {...(p.author !== undefined ? { author: p.author } : {})}
                imageUrl={p.featuredImage}
                imageAlt={p.featuredImageAlt}
                photographerName={p.photographerName ?? null}
                photographerUrl={p.photographerUrl ?? null}
                locale={locale}
                priority={false}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-fg-soft border-border rounded-xl border border-dashed px-4 py-12 text-center text-sm">
          {isFr ? `Aucun article ne correspond à « ${query} ».` : `No article matches “${query}”.`}
        </p>
      )}
    </div>
  );
}
