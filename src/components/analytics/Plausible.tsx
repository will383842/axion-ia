"use client";
// use-client: la garde `urlPorteUnSecret` a besoin du pathname courant — le
// layout racine ne peut pas appeler `headers()` sans rendre tout le site
// dynamique (budget Web Vitals).
// Plausible analytics integration (Sprint 23 / M11).
//
// Self-hosted privacy-first analytics, GDPR-compliant sans cookies (CNIL OK
// sans bandeau consentement). Script servi depuis plausible.axion-ia.com.
//
// Usage : <Plausible /> dans le root layout. No-op si NEXT_PUBLIC_PLAUSIBLE_DOMAIN
// pas defini (preserve dev sans appel reseau parasite).

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { pagePrivee, urlEstConsoleAdmin, urlPorteUnSecret } from "@/lib/analytics/routes-privees";
import {
  installerGardeNavigation,
  masquerProvenanceInterne,
  traceursTiersCharges,
} from "@/lib/analytics/garde-navigation";
import { installerGardePlausible, surveillerClics } from "@/lib/analytics/mesure-plausible";
import { trackEvent } from "@/lib/analytics/plausible-tracker";

// Re-export pour préserver l'API publique historique. La SSOT est dans
// `src/lib/analytics/plausible-tracker.ts` (helper pur). Voir A3.2.
export { trackEvent };

// Dès le chargement du module, donc avant tout effet et tout script tiers.
if (typeof window !== "undefined") {
  masquerProvenanceInterne();
  if (process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN) installerGardePlausible();
}

export function Plausible() {
  const domain = process.env.NEXT_PUBLIC_PLAUSIBLE_DOMAIN || undefined;
  const apiUrl = process.env.NEXT_PUBLIC_PLAUSIBLE_API_URL || "https://plausible.axion-ia.com";
  const pathname = usePathname();
  const vue = useRef<string | null>(null);
  const arrivee = useRef<string | null>(pathname);

  useEffect(() => installerGardeNavigation(), []);
  useEffect(() => {
    if (domain) installerGardePlausible();
  }, [domain]);

  // Filet pour la console dont le préfixe n'annonce rien : sa coquille n'est connue qu'affichée.
  // Jamais au chargement direct, donc pas de boucle.
  useEffect(() => {
    if (pathname === arrivee.current) return;
    arrivee.current = null;
    if (traceursTiersCharges() && pagePrivee(window.location.pathname)) window.location.reload();
  }, [pathname]);

  // Une page vue par changement de chemin ; une page privée traversée compte comme un départ.
  useEffect(() => {
    if (!domain) return;
    const chemin = window.location.pathname;
    if (chemin === vue.current) return;
    vue.current = chemin;
    const envoyer = () => trackEvent("pageview");
    if ((document as { prerendering?: boolean }).prerendering) {
      document.addEventListener("prerenderingchange", envoyer, { once: true });
    } else {
      envoyer();
    }
  }, [domain, pathname]);

  useEffect(() => {
    if (!domain) return;
    const retour = (e: PageTransitionEvent) => {
      if (e.persisted) trackEvent("pageview");
    };
    window.addEventListener("pageshow", retour);
    const arreter = surveillerClics();
    return () => {
      window.removeEventListener("pageshow", retour);
      arreter();
    };
  }, [domain]);

  if (!domain) return null;
  // 🔴 Le portail stagiaire porte son jeton d'authentification DANS le chemin : sur ces pages
  // et sur la console, le script n'est pas chargé. Cf. `routes-privees.ts`.
  if (urlPorteUnSecret(pathname) || urlEstConsoleAdmin(pathname)) return null;

  // strategy="afterInteractive" → script chargé après hydration (n'impacte pas LCP).
  //
  // Variante `manual` : une fois chargé, un script ne se décharge pas. La variante automatique
  // envoyait encore `location.href` après une navigation vers une page privée (page vue, clic
  // sortant, téléchargement). Pages vues et clics partent donc de chez nous, par `trackEvent`.
  //
  // ⚠️ AUDIT 2026-07-21 — NE PAS réintroduire `404.` ni `.web-vitals` : ces extensions
  // n'existent pas dans plausible/community-edition:v3.0.1 et font 404 le script entier.
  return (
    <Script
      defer
      data-domain={domain}
      src={`${apiUrl}/js/script.manual.js`}
      strategy="afterInteractive"
    />
  );
}
