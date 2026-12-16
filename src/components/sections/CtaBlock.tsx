import * as React from "react";
import { Container } from "@/components/layout/Container";
import { cn } from "@/lib/utils";
import { marqueInsecable } from "@/components/ui/marque-insecable";

interface CtaBlockProps {
  eyebrow?: string;
  title: React.ReactNode;
  /** Optional emphasized portion (rendered serif italic terracotta-soft). */
  titleEm?: React.ReactNode;
  /** Trailing portion after `titleEm`. */
  titleTail?: React.ReactNode;
  description?: React.ReactNode;
  cta: React.ReactNode;
  /**
   * `mocha` (default) = brun-aubergine riche. `paper` = blanc. `sand` = ivoire chaud.
   * `terracotta` = bandeau chaud signature (CTA marketing forts).
   * `dark` is kept as an alias of `mocha` for backward compat with v1/v2 callers.
   */
  tone?: "mocha" | "paper" | "sand" | "dark" | "light" | "terracotta";
  /**
   * Rythme vertical. `default` : bloc de page (96 → 144 px). `compact` :
   * 32 → 48 px, pour la fin d'un article, où ce bloc suit déjà une dizaine
   * d'autres (2026-09-02, Will : « énormément d'espace blanc, il faut pas mal
   * scroller »). Les pages marketing gardent le rythme par défaut.
   */
  spacing?: "default" | "compact";
  className?: string;
}

const toneClasses: Record<NonNullable<CtaBlockProps["tone"]>, string> = {
  mocha: "bg-mocha-rich text-mocha-fg",
  dark: "bg-mocha-rich text-mocha-fg",
  paper: "bg-paper text-fg",
  light: "bg-paper text-fg",
  sand: "bg-sand text-fg",
  terracotta: "bg-terracotta text-mocha-fg",
};

const eyebrowClasses: Record<NonNullable<CtaBlockProps["tone"]>, string> = {
  mocha: "text-mocha-fg/70",
  dark: "text-mocha-fg/70",
  paper: "text-fg-muted",
  light: "text-fg-muted",
  sand: "text-fg-muted",
  terracotta: "text-mocha-fg/75",
};

const descriptionClasses: Record<NonNullable<CtaBlockProps["tone"]>, string> = {
  mocha: "text-mocha-fg/85",
  dark: "text-mocha-fg/85",
  paper: "text-fg-soft",
  light: "text-fg-soft",
  sand: "text-fg-soft",
  terracotta: "text-mocha-fg/90",
};

const titleClasses: Record<NonNullable<CtaBlockProps["tone"]>, string> = {
  mocha: "text-mocha-fg",
  dark: "text-mocha-fg",
  paper: "text-fg",
  light: "text-fg",
  sand: "text-fg",
  terracotta: "text-mocha-fg",
};

const emClasses: Record<NonNullable<CtaBlockProps["tone"]>, string> = {
  mocha: "text-terracotta-soft",
  dark: "text-terracotta-soft",
  paper: "text-terracotta",
  light: "text-terracotta",
  sand: "text-terracotta",
  terracotta: "text-paper",
};

// Editorial v3 — full-width conversion block, default tone = mocha-rich
// (alternative au noir). Title supports italic-editorial accent via titleEm.
export function CtaBlock({
  eyebrow,
  title,
  titleEm,
  titleTail,
  description,
  cta,
  tone = "mocha",
  spacing = "default",
  className,
}: CtaBlockProps) {
  return (
    <section
      className={cn(
        "relative overflow-hidden",
        spacing === "compact" ? "py-8 sm:py-10 lg:py-12" : "py-24 sm:py-28 lg:py-36",
        toneClasses[tone],
        className,
      )}
    >
      <Container className="relative">
        <div className="max-w-3xl">
          {eyebrow ? (
            <p
              className={cn(
                "mb-5 text-[13px] font-medium tracking-[0.16em] uppercase",
                eyebrowClasses[tone],
              )}
            >
              {eyebrow}
            </p>
          ) : null}
          <h2
            className={cn(
              "text-[clamp(2.25rem,5vw,4.5rem)] leading-[1.02] font-semibold tracking-tight",
              titleClasses[tone],
            )}
          >
            {marqueInsecable(title)}
            {titleEm ? (
              <>
                {/* Espace TEXTUELLE, pas seulement visuelle — même correctif que
                    `Section` et `FaqBlock` (2026-08-10). `mx-2` séparait les mots
                    à l'œil mais pas dans le DOM : le CTA de la FAQ était lu
                    « Posez-la,on vous répond » par les lecteurs d'écran et les
                    moteurs. Ce composant ferme ~38 pages — le défaut ne se voyait
                    que sur celles qui passent un `titleEm`. */}{" "}
                <span
                  className={cn("italic", emClasses[tone])}
                  style={{ fontFamily: "var(--font-serif)", fontWeight: 500 }}
                >
                  {marqueInsecable(titleEm)}
                </span>
              </>
            ) : null}
            {marqueInsecable(titleTail)}
          </h2>
          {description ? (
            <p
              className={cn(
                "mt-6 max-w-2xl text-lg leading-relaxed sm:text-xl",
                descriptionClasses[tone],
              )}
            >
              {description}
            </p>
          ) : null}
          <div className="mt-12 flex flex-wrap gap-4">{cta}</div>
        </div>
      </Container>
    </section>
  );
}
