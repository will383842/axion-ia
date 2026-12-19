"use client";
// use-client: useReportWebVitals is a client-only hook by design — RUM
// metrics ship from the browser via navigator.sendBeacon.

import { useEffect } from "react";
import { useReportWebVitals } from "next/web-vitals";
import { usePathname } from "next/navigation";
import {
  urlEstConsoleAdmin,
  urlPorteUnSecret,
  urlSansMesureDePerformance,
} from "@/lib/analytics/routes-privees";
import { useLocale } from "next-intl";
import { readAnalyticsConsent } from "./CookieConsent";

const VITALS_ENDPOINT = "/api/vitals";

interface VitalsPayload {
  id: string;
  name: string;
  value: number;
  rating: string;
  delta: number;
  navigationType: string;
  href: string;
  // P-304 / P-500 — payload enrichi pour analytics + dashboard Sprint 20
  // /admin/pseo-stats. Ces champs permettent d'agréger LCP/INP/CLS par route
  // (template Next, pas href absolu), par locale, par condition réseau et
  // par device pour piloter les patches perf data-driven.
  route: string;
  locale: string;
  effectiveType: string | null;
  deviceMemory: number | null;
  // P2-30 (audit re-run 2026-05-15 AGENT 8) — enrichissement client.
  // Permet au dashboard /admin/web-vitals d'agréger p75 par device
  // (mobile vs desktop vs tablet), par session anonyme (regrouper les samples
  // d'un même utilisateur sans cookie tracker), et par pageType (template
  // de page : "blog", "ville", "audit", "home" etc.). Tous optionnels —
  // backward-compatible avec les anciens clients en cache.
  deviceType: string | null;
  userAgent: string | null;
  sessionId: string | null;
  pageType: string | null;
}

/**
 * P2-30 — Classification simple device type via matchMedia + UA hints.
 * Cohérent avec les conventions Google CrUX `formFactor` (PHONE / TABLET / DESKTOP).
 */
function detectDeviceType(): "mobile" | "tablet" | "desktop" {
  if (typeof window === "undefined") return "desktop";
  // matchMedia hover/pointer = signal le plus fiable mobile-first.
  // - coarse pointer + no-hover = touch device (mobile/tablet)
  // - fine pointer = mouse (desktop) OU stylet tablet (cas rare ignoré)
  const coarsePointer = window.matchMedia("(pointer:coarse)").matches;
  const noHover = window.matchMedia("(hover:none)").matches;
  if (coarsePointer && noHover) {
    // Tablet vs mobile : largeur écran. 768px breakpoint Tailwind `md`.
    return window.innerWidth >= 768 ? "tablet" : "mobile";
  }
  return "desktop";
}

/**
 * P2-30 — Session ID éphémère (sessionStorage UUID v4). Permet d'agréger
 * les Web Vitals d'un même utilisateur dans le dashboard sans cookie tracker
 * (RGPD-friendly). Reset à chaque nouvelle tab/window.
 */
function getOrCreateSessionId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const KEY = CLE_SESSION;
    let id = window.sessionStorage.getItem(KEY);
    if (!id) {
      // crypto.randomUUID disponible Chrome 92+/Safari 15.4+/FF 95+ (~98% trafic).
      const fallback = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      id =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : fallback;
      window.sessionStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    // sessionStorage peut throw (mode privé Safari historique, quotas).
    return null;
  }
}

const CLE_SESSION = "_axion_wv_sid";

/**
 * Champs qui permettent de relier des mesures entre elles : l'identifiant de
 * session (écrit dans `sessionStorage`) et l'agent utilisateur.
 *
 * 🔴 Ils ne partent QU'APRÈS « Accepter » sur le bandeau. Écrire un
 * identifiant dans le navigateur est un traceur au sens de l'article 82 ; la
 * politique de cookies ne déclare que Plausible comme mesure exemptée, pas cet
 * identifiant. Sans accord : aucune écriture, l'identifiant d'une session
 * antérieure est effacé, et la mesure part anonyme (valeur, route, appareil).
 */
export function champsIdentifiants(): { userAgent: string | null; sessionId: string | null } {
  if (readAnalyticsConsent() !== "accepted") {
    try {
      window.sessionStorage.removeItem(CLE_SESSION);
    } catch {
      // sessionStorage indisponible : rien à effacer.
    }
    return { userAgent: null, sessionId: null };
  }
  const userAgent =
    typeof navigator !== "undefined" && typeof navigator.userAgent === "string"
      ? navigator.userAgent.slice(0, 200)
      : null;
  return { userAgent, sessionId: getOrCreateSessionId() };
}

/**
 * P2-30 — Classification pageType depuis le pathname Next 16. Cohérent
 * avec les sections de doctrine et utilisé pour agrégation dashboard p75
 * par type de template (mesure les régressions perf par template, pas par
 * page individuelle).
 */
function inferPageType(pathname: string): string {
  if (!pathname || pathname === "/" || /^\/(fr|en)\/?$/.test(pathname)) return "home";
  const segments = pathname
    .replace(/^\/(fr|en)\//, "")
    .split("/")
    .filter(Boolean);
  if (segments.length === 0) return "home";
  const head = segments[0] ?? "other";
  // Templates pSEO villes — distincts pour mesurer la régression sur 12 942 routes.
  if (head === "implantations") return "pseo-ville";
  if (["audit", "interventions", "implementation"].includes(head) && segments[1] === "par-ville") {
    return `pseo-${head}`;
  }
  // Templates content factory.
  if (head === "blog") return "blog";
  if (head === "actualites") return "news";
  if (head === "cas-concrets") return "case-study";
  if (head === "faq") return "faq";
  if (head === "aide" || head === "centre-aide") return "help";
  if (head === "connaissances") return "knowledge";
  if (head === "equipe") return "team";
  if (head === "tarifs") return "pricing";
  if (head === "appel" || head === "book-a-call") return "booking";
  return head;
}

// `Network Information API` shape — non typé par lib.dom.d.ts en 2026
// (Working Draft). On fait une narrowing manuelle.
interface NetworkInformation {
  effectiveType?: "slow-2g" | "2g" | "3g" | "4g";
}
interface NavigatorWithExtras extends Navigator {
  connection?: NetworkInformation;
  deviceMemory?: number;
}

/**
 * Plausible Web Vitals plugin emission (audit 2026-05-15 P0 monitoring §8.8).
 *
 * On émet un event custom canonique "Web Vital" via `window.plausible(name, opts)`,
 * avec props ajustés pour pouvoir agréger en custom dashboard Plausible (filter
 * par metric, rating, page).
 *
 * ⚠️ AUDIT 2026-07-21 — ce chemin repose sur l'extension `tagged-events`, PAS sur
 * `.web-vitals.js` : cette dernière n'existe pas dans community-edition v3.0.1 et
 * a été retirée de l'URL du script (elle la faisait 404 en entier, cf.
 * `Plausible.tsx`). L'émission manuelle ci-dessous est donc inchangée et reste
 * fonctionnelle. La source de vérité des Web Vitals demeure le RUM `/api/vitals`.
 *
 * Fail-soft : si `window.plausible` absent (script bloqué adblock, env dev
 * sans NEXT_PUBLIC_PLAUSIBLE_DOMAIN), on swallow silencieusement.
 */
interface PlausibleVitalProps {
  readonly metric: string;
  readonly value: number;
  readonly rating: string;
  readonly page: string;
}

function emitPlausibleVital(props: PlausibleVitalProps): void {
  if (typeof window === "undefined") return;
  const fn = (window as unknown as { plausible?: (n: string, o?: unknown) => void }).plausible;
  if (typeof fn !== "function") return;
  try {
    fn("Web Vital", { props });
  } catch {
    // swallow — analytics ne doit jamais affecter l'UX
  }
}

/**
 * P1-20 (audit re-run 2026-05-15 AGENT 1) — LoAF + Long Tasks observer.
 *
 * `useReportWebVitals` couvre LCP/FCP/CLS/TTFB/INP. Pour atteindre le
 * standard 2026 RUM-grade (AGENT 1 §1.1), il faut aussi observer :
 *  - **LoAF (Long Animation Frames API)** — Chrome 123+, successeur de
 *    Long Tasks. Identifie frames > 50ms avec script attribution +
 *    render time. Permet de diagnostiquer pourquoi INP est mauvais.
 *  - **Long Tasks** — Chrome 58+, fallback pour Safari/Firefox.
 *
 * Les entries sont émises vers /api/vitals avec name = "LoAF" ou
 * "LongTask" et value = duration (ms). Throttle : on ne ship que les
 * frames > 100ms (sous-représente la cardinalité, focus sur les
 * vraies dégradations UX).
 */
function observeFrameDegradations(
  pathname: string,
  locale: string,
  ship: (payload: VitalsPayload) => void,
): () => void {
  if (typeof PerformanceObserver === "undefined") return () => {};

  const observers: PerformanceObserver[] = [];
  // P2-30 — enrichissement client réutilisé entre observers.
  const deviceType = detectDeviceType();
  const pageType = inferPageType(pathname);

  // LoAF (Chrome 123+). Test via supportedEntryTypes pour éviter throw.
  if (PerformanceObserver.supportedEntryTypes.includes("long-animation-frame")) {
    try {
      const obs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration <= 250) continue;
          ship({
            id: `loaf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: "LoAF",
            value: entry.duration,
            rating: entry.duration > 200 ? "poor" : "needs-improvement",
            delta: entry.duration,
            navigationType: "loaf",
            href: typeof window !== "undefined" ? window.location.href : "",
            route: pathname,
            locale,
            effectiveType: null,
            deviceMemory: null,
            deviceType,
            ...champsIdentifiants(),
            pageType,
          });
        }
      });
      obs.observe({ type: "long-animation-frame", buffered: true });
      observers.push(obs);
    } catch {
      // PerformanceObserver throws if entry type unsupported at runtime.
    }
  } else if (PerformanceObserver.supportedEntryTypes.includes("longtask")) {
    // Fallback legacy Long Tasks (Safari + Firefox + Chrome < 123).
    try {
      const obs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration <= 250) continue;
          ship({
            id: `longtask-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: "LongTask",
            value: entry.duration,
            rating: entry.duration > 200 ? "poor" : "needs-improvement",
            delta: entry.duration,
            navigationType: "longtask",
            href: typeof window !== "undefined" ? window.location.href : "",
            route: pathname,
            locale,
            effectiveType: null,
            deviceMemory: null,
            deviceType,
            ...champsIdentifiants(),
            pageType,
          });
        }
      });
      obs.observe({ type: "longtask", buffered: true });
      observers.push(obs);
    } catch {
      // Swallow
    }
  }

  return () => {
    for (const obs of observers) obs.disconnect();
  };
}

// Reports CLS / LCP / INP / FCP / TTFB to /api/vitals (Node.js runtime —
// Hetzner self-hosted, cf. P-303). Uses sendBeacon when available so payload
// survives page unload, falls back to fetch keepalive otherwise. Fail-silent
// — no UI surface, no console noise.
//
// Sprint Web Vitals fix 2026-05-17 — skip routes admin (`/admin/*` quelle
// que soit la locale) car la console admin n'a pas besoin de RUM publique
// (private app, déjà loguée Sentry), génère du bruit /api/vitals 429
// (re-renders fréquents tables/forms → LoAF observer spam) et pollue la
// console DevTools utilisateur admin (vu incident Will 2026-05-17).
//
// 2026-09-09 — le motif vit désormais dans `routes-privees.ts`
// (`urlEstConsoleAdmin`). Il était ici en copie privée, et `SpeculationRules`
// en avait écrit une SECONDE, différente, qui ne pouvait jamais être vraie :
// la console recevait donc des règles de préchargement pendant que ce
// fichier-ci la sautait correctement. Deux gardes rédigées séparément pour le
// même périmètre divergent ; il n'y en a plus qu'une.
const isAdminRoute = urlEstConsoleAdmin;

export function WebVitals() {
  const pathname = usePathname();
  const locale = useLocale();
  // 🔴 `href` COMPLET est posté à `/api/vitals`, qui l'écrit dans
  // `data/vitals/*.ndjson` ET dans la table `WebVitalSample` — deux stockages
  // qu'aucune purge RGPD ne visite. Sur le portail, ce serait le jeton
  // d'émargement archivé en clair, côté serveur, sans date de péremption.
  const adminRoute =
    isAdminRoute(pathname) ||
    urlPorteUnSecret(pathname) ||
    // Score IA TPE-PME : aucune balise avant la case de l'Observatoire (cf. routes-privees.ts).
    urlSansMesureDePerformance(pathname);

  // P1-21 (audit re-run 2026-05-15) — INP attribution Chrome 124+.
  // `useReportWebVitals` ne supporte pas la prop `attribution` ; on appelle
  // donc directement `onINP` du package `web-vitals/attribution` (déjà
  // dep transitive de next/web-vitals). Permet de classer INP par
  // élément ciblé (button#submit, link.cta, etc.) + event type (click,
  // keydown, pointerdown). Le dashboard /admin/web-vitals peut ensuite
  // agréger les INP > 200 ms par élément pour diagnostic ciblé.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (adminRoute) return; // skip admin
    // Perf (lot 1 socle [locale]) : `web-vitals/attribution` est chargé après
    // le montage (import dynamique) au lieu de peser dans le First Load JS.
    // `annule` évite d'enregistrer l'observateur d'un effet déjà nettoyé
    // (navigation avant la fin du chargement) : le dernier effet enregistre.
    let annule = false;
    void import("web-vitals/attribution")
      .then(({ onINP }) => {
        if (annule) return;
        onINP(
          (metric) => {
            const nav = navigator as NavigatorWithExtras;
            const attribution = metric.attribution ?? {};
            const interactionTarget =
              (attribution as { interactionTarget?: string }).interactionTarget ?? null;
            const interactionType =
              (attribution as { interactionType?: string }).interactionType ?? null;
            const payload: VitalsPayload = {
              id: metric.id,
              name: "INP-attribution",
              value: metric.value,
              rating: metric.rating,
              delta: metric.delta,
              navigationType: metric.navigationType,
              href: window.location.href,
              route: pathname ?? "",
              locale,
              effectiveType: nav.connection?.effectiveType ?? null,
              deviceMemory: nav.deviceMemory ?? null,
              // P2-30 — enrichissement client.
              deviceType: detectDeviceType(),
              ...champsIdentifiants(),
              pageType: inferPageType(pathname ?? ""),
            };
            // Ajoute interactionTarget/Type comme suffix dans `id` pour
            // que /api/vitals route handler les capte sans changer le contrat.
            if (interactionTarget) {
              payload.id = `${payload.id}|target=${interactionTarget.slice(0, 60)}`;
            }
            if (interactionType) {
              payload.id = `${payload.id}|type=${interactionType}`;
            }
            const body = JSON.stringify(payload);
            try {
              if (typeof navigator.sendBeacon === "function") {
                const blob = new Blob([body], { type: "application/json" });
                navigator.sendBeacon(VITALS_ENDPOINT, blob);
              } else {
                void fetch(VITALS_ENDPOINT, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body,
                  keepalive: true,
                });
              }
            } catch {
              // Swallow
            }
          },
          { reportAllChanges: false },
        );
      })
      .catch(() => {
        // Swallow — analytics ne doit jamais affecter l'UX (chunk bloqué/hors ligne).
      });
    return () => {
      annule = true;
    };
  }, [pathname, locale, adminRoute]);

  // P1-20 — LoAF + Long Tasks observation post-mount.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (adminRoute) return; // skip admin
    const ship = (payload: VitalsPayload) => {
      const body = JSON.stringify(payload);
      try {
        if (typeof navigator.sendBeacon === "function") {
          const blob = new Blob([body], { type: "application/json" });
          navigator.sendBeacon(VITALS_ENDPOINT, blob);
        } else {
          void fetch(VITALS_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body,
            keepalive: true,
          });
        }
      } catch {
        // Swallow
      }
    };
    return observeFrameDegradations(pathname ?? "", locale, ship);
  }, [pathname, locale, adminRoute]);

  useReportWebVitals((metric) => {
    if (adminRoute) return; // skip admin
    const nav = typeof navigator !== "undefined" ? (navigator as NavigatorWithExtras) : null;
    const payload: VitalsPayload = {
      id: metric.id,
      name: metric.name,
      value: metric.value,
      rating: metric.rating,
      delta: metric.delta,
      navigationType: metric.navigationType,
      href: typeof window !== "undefined" ? window.location.href : "",
      route: pathname ?? "",
      locale,
      effectiveType: nav?.connection?.effectiveType ?? null,
      deviceMemory: nav?.deviceMemory ?? null,
      // P2-30 — enrichissement client.
      deviceType: typeof window !== "undefined" ? detectDeviceType() : null,
      ...champsIdentifiants(),
      pageType: inferPageType(pathname ?? ""),
    };
    const body = JSON.stringify(payload);
    try {
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        const blob = new Blob([body], { type: "application/json" });
        navigator.sendBeacon(VITALS_ENDPOINT, blob);
      } else {
        void fetch(VITALS_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: true,
        });
      }
    } catch {
      // Swallow — beacon failures must never affect UX.
    }

    // Plausible Web Vitals plugin — émet "Web Vital" en parallèle du POST
    // /api/vitals. Pas bloquant : si window.plausible absent (adblock, env
    // dev sans plugin), swallow. Round value pour limiter cardinalité.
    emitPlausibleVital({
      metric: metric.name,
      value: Math.round(metric.value),
      rating: metric.rating,
      page: pathname ?? "",
    });
  });
  return null;
}
