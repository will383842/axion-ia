"use client";
// use-client: scroll listener (window.scrollY) + state visible — interactif,
// ne peut pas être Server Component.

// Sticky CTA mobile — apparaît au scroll (>threshold px), masqué sur lg+.
// Augmente la conversion mobile sur les pages longues : le CTA principal
// reste accessible quel que soit le scroll.
//
// Honneur la safe-area iOS (env(safe-area-inset-bottom)) pour ne pas être
// recouvert par la home bar. Animation translateY pour entrer/sortir
// proprement, prefers-reduced-motion respecté.

import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { prefetchPourHref } from "@/lib/prefetch-appel";
import { trackFunnel } from "@/lib/tracking";
import { classeEvenementAppel } from "@/lib/appel/evenement-appel";

interface StickyMobileCtaProps {
  /** Cible du CTA principal (path interne i18n). */
  href: string;
  /** Label visible sur le bouton. */
  label: string;
  /** H10 : emplacement mesuré (événement Plausible « Appel clic », sans JS) quand `href` est `/appel`. */
  evenementDepuis?: string;
  /** Tracking analytics — émis comme data-cta. */
  track?: string;
  /** Scroll Y minimum avant apparition (px). Défaut 600 (~1 hero passé). */
  threshold?: number;
  /**
   * Mesure du tunnel (2026-10-05) : si `suivi` est fourni, un clic émet
   * « Landing CTA Clicked » avec `placement: "sticky"`. Facultatif : les autres
   * pages qui utilisent ce bouton n'émettent rien, comme avant.
   */
  suivi?: { landing: string };
  /**
   * `terracotta` : pages du tunnel apporteurs. La charte d'Axion-IA.com est
   * terracotta (le bleu est réservé aux liens) ; le bouton par défaut reste
   * celui des autres pages du site.
   */
  couleur?: "terracotta";
  /**
   * Identifiant d'un élément (le formulaire) : tant qu'il est visible dans la
   * fenêtre, le bouton se masque — il n'a plus d'utilité et recouvrirait le bas
   * du formulaire (la mention de confidentialité sous « Continuer »). Il se
   * réaffiche quand l'élément sort de l'écran. `IntersectionObserver` : aucun
   * calcul au scroll, aucun saut de mise en page (le bouton est `fixed`, il
   * glisse déjà hors écran, sans animation si `prefers-reduced-motion`).
   */
  masquerQuandVisible?: string;
}

export function StickyMobileCta({
  href,
  label,
  evenementDepuis,
  track,
  threshold = 600,
  suivi,
  couleur,
  masquerQuandVisible,
}: StickyMobileCtaProps) {
  const teinte =
    couleur === "terracotta"
      ? "bg-terracotta text-paper hover:bg-terracotta-deep focus-visible:ring-terracotta-on-mocha"
      : "bg-primary text-primary-fg hover:bg-primary-hover focus-visible:ring-primary";
  const classeEvenement = evenementDepuis ? classeEvenementAppel(evenementDepuis) : "";
  const [visible, setVisible] = useState(false);
  const landingSuivi = suivi?.landing;
  const auClic = landingSuivi
    ? () => trackFunnel("Landing CTA Clicked", { landing: landingSuivi, placement: "sticky" })
    : undefined;

  useEffect(() => {
    // P-200 — rAF + dedup pour limiter les setState à 1/frame (60 Hz).
    // Avant : chaque event scroll déclenchait setVisible() même si la valeur
    // était identique → React schedule un re-render → INP +20-40 ms mobile
    // sur pages longues. Désormais on coalesce dans rAF et on ne setState
    // que si la valeur change réellement.
    let scheduled = false;
    let lastVisible = false;
    let cibleVisible = false;
    const compute = () => {
      const past = window.scrollY > threshold;
      const nearBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 320;
      const next = past && !nearBottom && !cibleVisible;
      if (next !== lastVisible) {
        lastVisible = next;
        setVisible(next);
      }
      scheduled = false;
    };
    const onScroll = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(compute);
    };
    // Le formulaire est rendu par un composant client : il peut apparaître après
    // ce bouton. On le cherche à l'hydratation, puis on observe.
    let observateur: IntersectionObserver | null = null;
    const cible = masquerQuandVisible ? document.getElementById(masquerQuandVisible) : null;
    if (cible && typeof IntersectionObserver !== "undefined") {
      observateur = new IntersectionObserver((entrees) => {
        const derniere = entrees[entrees.length - 1];
        if (!derniere) return;
        cibleVisible = derniere.isIntersecting;
        compute();
      });
      observateur.observe(cible);
    }
    compute();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      observateur?.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [threshold, masquerQuandVisible]);

  return (
    <>
      {/* Mobile — barre pleine largeur en bas */}
      <div
        aria-hidden={!visible}
        className={`pointer-events-none fixed inset-x-0 bottom-0 z-40 transition-transform duration-300 ease-out motion-reduce:transition-none lg:hidden ${
          visible ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div
          className={`bg-paper/90 border-border supports-[backdrop-filter]:bg-paper/75 border-t px-4 pt-3 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.18)] backdrop-blur ${
            visible ? "pointer-events-auto" : "pointer-events-none"
          }`}
          style={{
            paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)",
          }}
        >
          <Link
            href={href as never}
            prefetch={prefetchPourHref(href)}
            onClick={auClic}
            {...(track ? { "data-cta": track } : {})}
            {...(visible ? {} : { tabIndex: -1 })}
            className={`${classeEvenement} ${teinte} flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-4 py-3.5 text-sm font-semibold tracking-tight whitespace-nowrap focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none sm:px-6`}
          >
            {label}
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Desktop — pastille flottante en bas à droite.
          ⚠️ `pointer-events-auto` sur le Link doit rester conditionné à
          `visible` : en CSS un enfant en `auto` REACTIVE le hit-testing malgré
          un parent en `none`. Le mettre en dur laissait une pastille invisible
          (`opacity-0`) cliquable en permanence en bas à droite. */}
      <div
        aria-hidden={!visible}
        className={`pointer-events-none fixed right-6 bottom-6 z-40 hidden transition-all duration-300 ease-out motion-reduce:transition-none lg:block ${
          visible ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
        }`}
      >
        <Link
          href={href as never}
          prefetch={prefetchPourHref(href)}
          onClick={auClic}
          {...(track ? { "data-cta": `${track}-desktop` } : {})}
          {...(visible ? {} : { tabIndex: -1 })}
          className={`${classeEvenement} ${teinte} inline-flex items-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold tracking-tight whitespace-nowrap shadow-[0_12px_28px_-8px_rgba(0,0,0,0.35)] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none ${
            visible ? "pointer-events-auto" : "pointer-events-none"
          }`}
        >
          {label}
          <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </div>
    </>
  );
}
