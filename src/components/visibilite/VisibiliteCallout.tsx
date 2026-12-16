// Encart « votre entreprise présentée sur Axion-IA.com » — bandeau compact
// réutilisable sur les pages services, pour renvoyer vers /visibilite-entreprise.
// Server Component, ZÉRO JS. Fond mocha pour ressortir sur la page.

import type { ReactNode } from "react";
import { ArrowRight, Globe, Link2 } from "lucide-react";
import { Container } from "@/components/layout/Container";
import { Cta } from "@/components/marketing/Cta";

export function VisibiliteCallout({ isFr }: { isFr: boolean }): ReactNode {
  const items: ReadonlyArray<{ icon: typeof Globe; label: string }> = [
    { icon: Globe, label: isFr ? "Votre entreprise présentée" : "Your company featured" },
    { icon: Link2, label: isFr ? "Un lien vers votre site" : "A link to your website" },
  ];

  return (
    <section className="bg-mocha-rich text-mocha-fg py-20 md:py-24 lg:py-28">
      <Container>
        <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-mocha-fg/70 text-[13px] font-medium tracking-[0.16em] uppercase">
              {isFr ? "Journée IA" : "AI Day"}
            </p>
            <h2 className="mt-4 text-[clamp(1.75rem,4vw,2.75rem)] leading-[1.05] font-semibold tracking-tight">
              {isFr ? "Votre entreprise présentée " : "Your company featured "}
              <span
                className="text-terracotta-soft italic"
                style={{ fontFamily: "var(--font-serif)" }}
              >
                {isFr ? "sur Axion-IA.com" : "on Axion-IA.com"}
              </span>
            </h2>
            <p data-speakable className="text-mocha-fg/85 mt-4 leading-relaxed">
              {isFr
                ? "Votre entreprise est présentée sur Axion-IA.com, avec un lien vers votre site, sur accord écrit."
                : "Your company is featured on Axion-IA.com, with a link to your website, by written agreement."}
            </p>
            <ul role="list" className="mt-6 flex flex-wrap gap-2">
              {items.map((it) => (
                <li
                  key={it.label}
                  className="bg-mocha-fg/10 text-mocha-fg inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium"
                >
                  <it.icon aria-hidden="true" className="text-terracotta-soft h-3.5 w-3.5" />
                  {it.label}
                </li>
              ))}
            </ul>
          </div>
          <div className="shrink-0">
            <Cta
              href="/visibilite-entreprise"
              variant="terracotta"
              size="lg"
              track="visibilite-callout"
            >
              {isFr ? "En savoir plus" : "Learn more"}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Cta>
          </div>
        </div>
      </Container>
    </section>
  );
}
