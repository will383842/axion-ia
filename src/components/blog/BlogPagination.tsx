// Pagination du hub /blog — liens réels, aucun JavaScript.
// Les pages 1 restent `/blog`, les suivantes `/blog/page/N` (adresses
// canoniques déjà servies par la route dédiée).
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** Chemin canonique d'une page du hub (page 1 = `/blog`, sinon `/blog/page/N`). */
export function blogPagePath(page: number): string {
  return page > 1 ? `/blog/page/${page}` : "/blog";
}

export type PaginationItem = number | "ellipsis";

/**
 * Fenêtre de numéros affichée : première, dernière, courante ± 1, avec des
 * points de suspension quand un intervalle est sauté. Au plus 7 entrées.
 */
export function paginationWindow(current: number, total: number): PaginationItem[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = new Set<number>([1, total, current - 1, current, current + 1]);
  if (current <= 3) {
    for (const p of [2, 3, 4]) pages.add(p);
  }
  if (current >= total - 2) {
    for (const p of [total - 1, total - 2, total - 3]) pages.add(p);
  }
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: PaginationItem[] = [];
  let previous = 0;
  for (const page of sorted) {
    if (page - previous > 1) out.push("ellipsis");
    out.push(page);
    previous = page;
  }
  return out;
}

const basePill =
  "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border px-3.5 text-[16px] font-semibold";
const linkPill = cn(
  basePill,
  "border-border-strong bg-paper text-fg hover:border-terracotta hover:text-terracotta-deep transition-colors",
);
const currentPill = cn(basePill, "border-mocha bg-mocha text-mocha-fg");

export interface BlogPaginationProps {
  readonly currentPage: number;
  readonly totalPages: number;
  readonly locale: string;
  readonly className?: string;
}

export function BlogPagination({
  currentPage,
  totalPages,
  locale,
  className,
}: BlogPaginationProps) {
  if (totalPages <= 1) return null;
  const isFr = locale === "fr";

  return (
    <nav
      aria-label={isFr ? "Pagination des articles" : "Articles pagination"}
      className={cn("mt-10", className)}
    >
      <ul className="flex flex-wrap items-center gap-2">
        {currentPage > 1 ? (
          <li>
            <Link
              rel="prev"
              href={blogPagePath(currentPage - 1) as never}
              className={linkPill}
            >
              <span aria-hidden="true">← </span>
              {isFr ? "Précédent" : "Previous"}
            </Link>
          </li>
        ) : null}

        {paginationWindow(currentPage, totalPages).map((item, index) =>
          item === "ellipsis" ? (
            <li key={`ellipsis-${index}`} aria-hidden="true" className="text-fg-muted px-1">
              …
            </li>
          ) : (
            <li key={item}>
              {item === currentPage ? (
                <span aria-current="page" className={currentPill}>
                  {item}
                </span>
              ) : (
                <Link href={blogPagePath(item) as never} className={linkPill}>
                  {item}
                </Link>
              )}
            </li>
          ),
        )}

        {currentPage < totalPages ? (
          <li>
            <Link
              rel="next"
              href={blogPagePath(currentPage + 1) as never}
              className={linkPill}
            >
              {isFr ? "Suivant" : "Next"}
              <span aria-hidden="true"> →</span>
            </Link>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
