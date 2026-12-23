// La présentation de l'entreprise sur Axion-IA.com, avec un lien vers son site
// (accord écrit, CGV 37.1). Seul avantage décidé : ni podcast, ni interviews, ni
// relais, ni référencement. Server Component. Photo Unsplash réelle
// (manifeste `visibilite-entreprise-unsplash.ts`, download-trigger CGU §6 + crédit).

import type { ReactNode } from "react";
import Image from "next/image";
import { FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import { UnsplashCredit } from "@/components/media/UnsplashCredit";
import { VISIBILITE_UNSPLASH } from "@/content/visibilite-entreprise-unsplash";

function bySlot(slot: string) {
  return VISIBILITE_UNSPLASH.find((i) => i.slot === slot);
}

interface Benefit {
  slot: string;
  icon: typeof FileText;
  accent: string;
  eyebrow: string;
  title: string;
  body: string;
  alt: string;
}

export function VisibiliteBenefits({ isFr }: { isFr: boolean }): ReactNode {
  const benefits: ReadonlyArray<Benefit> = [
    {
      slot: "page",
      icon: FileText,
      accent: "bg-sage-soft text-sage",
      eyebrow: isFr ? "Votre entreprise" : "Your company",
      title: isFr
        ? "Votre entreprise présentée sur Axion-IA.com, avec un lien vers votre site"
        : "Your company featured on Axion-IA.com, with a link to your website",
      body: isFr
        ? "Votre entreprise est présentée sur Axion-IA.com, avec un lien vers votre site. Rien n'est publié sans votre accord écrit."
        : "Your company is featured on Axion-IA.com, with a link to your website. Nothing is published without your written agreement.",
      alt: isFr
        ? "Ordinateur portable affichant une page web avec un canapé jaune, posé près d'un smartphone et de documents"
        : "Laptop showing a web page, next to a smartphone and documents",
    },
  ];

  return (
    <div className="flex flex-col gap-8 lg:gap-12">
      {benefits.map((b, i) => {
        const image = bySlot(b.slot);
        const reverse = i % 2 === 1;
        return (
          <div key={b.slot}>
            <div className="border-border bg-bg grid grid-cols-1 overflow-hidden rounded-3xl border lg:grid-cols-2 lg:items-stretch">
              <figure
                className={cn(
                  "relative order-first m-0 min-h-[240px] lg:min-h-[380px]",
                  reverse && "lg:order-last",
                )}
              >
                {image ? (
                  <Image
                    src={image.src}
                    alt={b.alt}
                    fill
                    sizes="(min-width: 1024px) 50vw, 100vw"
                    loading="lazy"
                    className="object-cover"
                  />
                ) : (
                  <span className="bg-sand block h-full w-full" aria-hidden="true" />
                )}
              </figure>
              <div className="flex flex-col justify-center gap-4 p-8 lg:p-12">
                <span
                  className={cn(
                    "inline-flex h-12 w-12 items-center justify-center rounded-2xl",
                    b.accent,
                  )}
                >
                  <b.icon aria-hidden="true" className="h-6 w-6" />
                </span>
                <p className="text-fg-muted text-[13px] font-semibold tracking-[0.16em] uppercase">
                  {b.eyebrow}
                </p>
                <h3 className="text-fg text-xl font-semibold tracking-tight lg:text-2xl">
                  {b.title}
                </h3>
                <p data-speakable data-answer className="text-fg-soft leading-relaxed">
                  {b.body}
                </p>
              </div>
            </div>
            {image ? (
              <UnsplashCredit
                photographerName={image.photographer}
                photographerUrl={image.photographerUrl}
                className="mt-1.5 px-1"
              />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
