import { ArrowUpRight } from "lucide-react";
import { buildFaqJsonLd } from "@/lib/seo";
import { JsonLd } from "./JsonLd";

interface FaqEntry {
  id: string;
  question: string;
  answer: string;
  /**
   * Liens affichés sous la réponse (chemin complet, préfixe de locale compris, comme `permalinkBase`). Ils ne font pas
   * partie du texte de la réponse : le `FAQPage` JSON-LD n'émet que `answer`.
   */
  liens?: ReadonlyArray<{ href: string; label: string }>;
}

interface FaqAccordionProps {
  items: ReadonlyArray<FaqEntry>;
  /** Set to false on a page that already emits its own FAQPage JSON-LD. */
  emitJsonLd?: boolean;
  /**
   * `@id` du nœud `Person` crédité comme auteur du `FAQPage`. Non fourni, la
   * factory retombe sur son défaut historique — Manon, la persona éditoriale
   * IA. Cohérent pour une FAQ produite par le générateur éditorial, faux sur
   * une page rédigée à la main : passer l'`@id` de la personne qui signe.
   */
  faqAuthorId?: string;
  className?: string;
  /**
   * Pose l'identifiant de chaque question sur son `<details>` (ancre `#faq-…`). Faux par défaut :
   * le HTML des pages existantes ne change pas.
   */
  ancres?: boolean;
  /**
   * If provided, each open answer renders a "permalink" CTA pointing to
   * `${permalinkBase}/${item.id}`. Use on the public FAQ index where each
   * question has its own dedicated, indexable page (WebPage + Question schema).
   */
  permalinkBase?: string;
  /** Locale-aware label for the permalink CTA. Default: "Page dédiée". */
  permalinkLabel?: string;
  /**
   * Niveau de titre des questions. Absent : la question reste un `<span>` dans le `<summary>` (HTML des pages
   * existantes inchangé). `"h3"` : la question devient un titre de niveau 3 (plan de page des fiches équipe).
   */
  questionAs?: "h3";
}

// FAQ accordion 100% CSS-only (`<details>/<summary>`) — aucun JS client, aucun
// hook (perfection FAQ 2026-05-31, axe F1) : retire `@radix-ui/react-accordion`
// du First Load JS de toute route portant des FAQ (hub, services). Même pattern
// a11y que `VilleFaqGeolocalisee` : `<ul role="list">` (évite les échecs axe
// `definition-list`), `data-faq-q`/`data-faq-a` conservés pour la Speakable
// Specification (sélecteurs CSS, indépendants du tag). Émet le `FAQPage` JSON-LD
// via la factory centralisée `buildFaqJsonLd` (Speakable auto-injecté).
export function FaqAccordion({
  items,
  emitJsonLd = true,
  faqAuthorId,
  className,
  ancres = false,
  permalinkBase,
  permalinkLabel = "Page dédiée",
  questionAs,
}: FaqAccordionProps) {
  const Question = questionAs ?? "span";
  const jsonLd = emitJsonLd
    ? buildFaqJsonLd(faqAuthorId ? { items, authorId: faqAuthorId } : { items })
    : null;

  return (
    <>
      <ul role="list" className={className}>
        {items.map((item) => (
          <li key={item.id}>
            <details
              id={ancres && item.id ? item.id : undefined}
              className="group border-border border-b"
            >
              <summary className="text-fg flex cursor-pointer list-none items-start justify-between gap-4 py-4 text-left text-base font-medium">
                <Question data-faq-q className="flex-1">
                  {item.question}
                </Question>
                <span
                  aria-hidden="true"
                  className="text-fg-muted mt-1 shrink-0 text-xl leading-none transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <div className="pb-5">
                <p data-faq-a data-answer className="text-fg-soft text-[15px] leading-relaxed">
                  {item.answer}
                </p>
                {item.liens && item.liens.length > 0 ? (
                  <ul role="list" className="mt-3 flex flex-wrap gap-x-5">
                    {item.liens.map((lien) => (
                      <li key={lien.href}>
                        <a
                          href={lien.href}
                          className="text-terracotta inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-2"
                        >
                          {lien.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {permalinkBase ? (
                  <a
                    href={`${permalinkBase}/${item.id}`}
                    className="text-primary hover:text-primary/80 mt-4 inline-flex items-center gap-1 text-sm font-medium"
                  >
                    {permalinkLabel}
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : null}
              </div>
            </details>
          </li>
        ))}
      </ul>
      {jsonLd ? <JsonLd data={jsonLd} /> : null}
    </>
  );
}
