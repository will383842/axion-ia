"use client";
// use-client: Cloudflare Turnstile widget injecte script + render dans DOM,
// callback de token nécessite state React → client-only par définition.
// Audit E2E 2026-05-11 P0-CONF-02 — widget Cloudflare Turnstile.
//
// Pattern : composant invisible (size=invisible) qui charge l'API CF Turnstile
// une fois (`turnstile/v0/api.js`), génère un token, et l'expose au form parent
// via `onToken(token)`. Le form parent injecte le token dans FormData sous le
// nom `cf-turnstile-response` (le serveur le lit via `formData.get("cf-turnstile-response")`).
//
// Comportements :
//  - `NEXT_PUBLIC_TURNSTILE_SITE_KEY` absent → composant ne rend rien et
//    n'émet pas de token. Le serveur :
//      * en dev (`NEXT_PUBLIC_APP_ENV=development`) : fail-soft → action passe.
//      * en prod sans secret server : fail-closed → action rejetée.
//    Dans ce dernier cas, set au moins une DEV key sur Coolify (cf.
//    `_AUDIT/E2E-2026-05-09/ACTIONS-WILL-MANUELLES.md`).
//  - site key de TEST CF (`1x...AA`) → token toujours passé.
//  - site key réelle → challenge si suspect, sinon transparent.
//
// Sécurité : Turnstile token expire 5 min après émission. Le composant
// auto-refresh via `expired-callback`.

import * as React from "react";

import { trackEvent } from "@/lib/analytics/plausible-tracker";

interface TurnstileGlobal {
  render: (
    container: HTMLElement,
    opts: {
      sitekey: string;
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: (code?: string) => void;
      "timeout-callback"?: () => void;
      theme?: "light" | "dark" | "auto";
      size?: "normal" | "compact" | "invisible";
      action?: string;
      cData?: string;
      appearance?: "always" | "execute" | "interaction-only";
      execution?: "render" | "execute";
      retry?: "auto" | "never";
      "refresh-expired"?: "auto" | "manual" | "never-expire";
    },
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
  execute: (widgetId: string) => void;
  getResponse: (widgetId: string) => string | undefined;
}

declare global {
  interface Window {
    turnstile?: TurnstileGlobal;
    __axionTurnstileReadyQueue?: Array<(ok: boolean) => void>;
  }
}

const TURNSTILE_SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const SCRIPT_ID = "axion-turnstile-script";

// Résout `true` si l'API Turnstile est chargée, `false` si le chargement échoue
// (script bloqué par une extension/DNS, ex. brunhild.challenges.cloudflare.com
// filtré par un bloqueur → net::ERR_NAME_NOT_RESOLVED). Le `false` permet aux
// forms d'afficher un message clair au lieu de « Une erreur est survenue ».
const SCRIPT_LOAD_TIMEOUT_MS = 8000;

/** Attente maximale d'un jeton au moment de l'envoi (même valeur que `NewsletterForm`). */
const ATTENTE_JETON_MS = 8000;
const SCRIPT_ABSENT = "script-absent";
const RENDU_IMPOSSIBLE = "rendu-impossible";
/** Rien n'est affiché : remonter le widget ne détruit rien. */
const aucunWidget = (motif: string) => motif === SCRIPT_ABSENT || motif === RENDU_IMPOSSIBLE;

function loadTurnstileScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    if (window.turnstile) return resolve(true);

    // Timeout de secours : certains bloqueurs avalent la requête sans déclencher
    // `onerror` → sans ce garde-fou, la promesse ne se résoudrait jamais et le
    // form soumettrait sans token en silence. `resolve` étant idempotent, un
    // onload/onerror ultérieur est sans effet.
    const timer = setTimeout(() => {
      document.getElementById(SCRIPT_ID)?.remove(); // cf. `terminer` plus bas
      resolve(false);
    }, SCRIPT_LOAD_TIMEOUT_MS);
    const settle = (ok: boolean) => {
      clearTimeout(timer);
      resolve(ok);
    };

    window.__axionTurnstileReadyQueue ??= [];
    window.__axionTurnstileReadyQueue.push(settle);

    if (document.getElementById(SCRIPT_ID)) return; // already injected

    const s = document.createElement("script");
    s.id = SCRIPT_ID;
    s.src = TURNSTILE_SCRIPT;
    s.async = true;
    s.defer = true;
    const terminer = (ok: boolean) => {
      // 🔴 Après un échec, la balise doit PARTIR : tant qu'elle reste, « already
      // injected » (ci-dessus) empêche toute nouvelle tentative, et un candidat
      // qui débloque Cloudflare devait recharger la page, donc perdre sa saisie.
      if (!ok) {
        // Balise déjà remplacée par une plus récente : c'est elle qui conclura.
        const courante = document.getElementById(SCRIPT_ID);
        if (courante && courante !== s) return;
        s.remove();
      }
      (window.__axionTurnstileReadyQueue ?? []).forEach((fn) => fn(ok));
      window.__axionTurnstileReadyQueue = [];
    };
    // Certains bloqueurs servent un script VIDE : `load` part, mais sans API.
    s.onload = () => terminer(!!window.turnstile);
    s.onerror = () => terminer(false);
    document.head.appendChild(s);
  });
}

export interface TurnstileWidgetProps {
  onToken: (token: string) => void;
  onExpire?: () => void;
  /**
   * Appelé quand Turnstile ne peut PAS fonctionner : script bloqué
   * (extension/DNS) ou challenge en échec. Permet au form d'afficher un
   * message clair (« captcha bloqué par une extension ») plutôt qu'une
   * erreur générique après une soumission vouée à échouer.
   *
   * `motif` : code d'erreur Cloudflare, ou `script-absent` / `rendu-impossible`
   * (aucun widget à l'écran dans ces deux cas). Jamais de donnée personnelle.
   */
  onBlocked?: (motif: string) => void;
  /** Action label envoyé à CF pour analytics (optionnel). */
  action?: string;
  /** Visible (challenge interactif) ou invisible (managed). Default invisible. */
  size?: "invisible" | "compact" | "normal";
  /** Pour skip le widget côté tests (Playwright peut injecter un token mock). */
  disabled?: boolean;
}

/**
 * Cloudflare Turnstile widget — invisible par défaut.
 * Le form parent doit conserver le token dans son state et le pousser dans
 * FormData sous le nom `cf-turnstile-response`.
 */
export function TurnstileWidget({
  onToken,
  onExpire,
  onBlocked,
  action,
  size = "invisible",
  disabled = false,
}: TurnstileWidgetProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const widgetIdRef = React.useRef<string | null>(null);
  const siteKey = process.env["NEXT_PUBLIC_TURNSTILE_SITE_KEY"];

  React.useEffect(() => {
    if (disabled) return;
    if (!siteKey) return;
    if (!containerRef.current) return;

    let cancelled = false;

    loadTurnstileScript().then((loaded) => {
      if (cancelled) return;
      // Script bloqué (extension/DNS) ou API absente → on prévient le form.
      if (!loaded || !window.turnstile) {
        onBlocked?.(SCRIPT_ABSENT);
        return;
      }
      if (!containerRef.current) return;
      if (widgetIdRef.current) return; // already rendered

      try {
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: siteKey,
          // Cloudflare a RETIRÉ "invisible" des valeurs de `size` (désormais
          // compact | flexible | normal). Passer size:"invisible" fait lever
          // `TurnstileError: Invalid value for parameter "size"` → render()
          // échoue → AUCUN token n'est émis → « Captcha échoué » même quand le
          // formulaire est bien hydraté. Pour un comportement quasi-invisible
          // avec un widget « Managed », on n'envoie PAS de `size` et on utilise
          // `appearance:"interaction-only"` : le widget ne s'affiche QUE si un
          // défi interactif est requis ; sinon pass silencieux (token sans UI).
          ...(size === "invisible" ? { appearance: "interaction-only" as const } : { size }),
          action: action ?? "submit",
          theme: "light",
          retry: "auto",
          "refresh-expired": "auto",
          callback: (token: string) => {
            onToken(token);
          },
          "expired-callback": () => {
            onExpire?.();
          },
          "error-callback": (code?: string) => {
            // Challenge en échec (souvent le backend CF bloqué par un
            // bloqueur : brunhild.challenges.cloudflare.com). Le token est
            // vidé ET on signale le blocage pour un message clair.
            onExpire?.();
            onBlocked?.(/^\d{1,8}$/.test(String(code)) ? String(code) : "code-inconnu");
          },
        });
      } catch {
        // Render échoue (ex. paramètre invalide) : token vide → on signale.
        onBlocked?.(RENDU_IMPOSSIBLE);
      }
    });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          /* noop */
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey, size, action, disabled, onToken, onExpire, onBlocked]);

  // Si pas de site key configurée, on rend juste un placeholder vide.
  // En dev ça permet aux forms de soumettre quand même.
  if (!siteKey) return null;

  // 🔴 PAS de `aria-hidden` ici. Le conteneur était marqué caché aux lecteurs
  // d'écran, ce qui n'était juste que dans le cas silencieux. Dès que
  // Cloudflare décide de servir un défi INTERACTIF, c'est une case à cocher
  // obligatoire qui atterrit dans ce div : `aria-hidden` la retirait de l'arbre
  // d'accessibilité, donc un utilisateur au lecteur d'écran ne pouvait pas
  // savoir qu'elle existait — ni, par conséquent, envoyer le formulaire.
  // Quand rien n'est rendu, le div est vide : il n'y a rien à annoncer.
  return <div ref={containerRef} className="turnstile-widget" />;
}

/**
 * Hook pratique : `useTurnstileToken()` → `{ token, widget, reset }`.
 * À utiliser dans les forms qui veulent juste un token avant submit.
 */
export function useTurnstileToken(action?: string): {
  token: string;
  widget: React.ReactElement;
  reset: () => void;
  /** `true` si Turnstile ne peut pas fonctionner (script/challenge bloqué). */
  blocked: boolean;
  /**
   * À appeler AVANT l'envoi : attend le jeton (8 s au plus), en relançant le
   * chargement du script s'il avait échoué. `null` : aucun jeton ; l'appelant envoie
   * quand même si son serveur l'accepte. Chaîne vide : Turnstile n'est pas configuré (développement).
   */
  attendreJeton: () => Promise<string | null>;
} {
  const [token, setToken] = React.useState<string>("");
  const [blocked, setBlocked] = React.useState(false);
  const [resetKey, setResetKey] = React.useState(0);
  // Lus par `reset` et `attendreJeton`, qui courent hors du cycle de rendu.
  const jetonRef = React.useRef("");
  const motifRef = React.useRef("");

  const widget = React.useMemo(
    () => (
      <TurnstileWidget
        key={resetKey}
        onToken={(tok) => {
          jetonRef.current = tok;
          motifRef.current = "";
          setBlocked(false);
          setToken(tok);
        }}
        onExpire={() => {
          jetonRef.current = "";
          setToken("");
        }}
        onBlocked={(motif) => {
          motifRef.current = motif;
          setBlocked(true);
        }}
        {...(action !== undefined ? { action } : {})}
      />
    ),
    [resetKey, action],
  );

  const reset = React.useCallback(() => {
    // 🔴 Sans jeton en main, le widget travaille encore : c'est peut-être une
    // case que la personne est en train de cocher. Le remonter la lui retirait à
    // chaque envoi refusé. On ne remonte que pour remplacer un jeton consommé,
    // ou quand aucun widget n'a pu s'afficher.
    const remonter = jetonRef.current !== "" || aucunWidget(motifRef.current);
    motifRef.current = "";
    setBlocked(false);
    if (!remonter) return;
    jetonRef.current = "";
    setToken("");
    setResetKey((k) => k + 1);
  }, []);

  const attendreJeton = React.useCallback(async (): Promise<string | null> => {
    if (!process.env["NEXT_PUBLIC_TURNSTILE_SITE_KEY"]) return "";
    if (aucunWidget(motifRef.current)) reset();
    const limite = Date.now() + ATTENTE_JETON_MS;
    while (!jetonRef.current && !aucunWidget(motifRef.current) && Date.now() < limite) {
      await new Promise((r) => setTimeout(r, 100));
    }
    if (jetonRef.current) return jetonRef.current;
    // Sans cette mesure, personne ne verrait ces blocages.
    // Le code et le nom du formulaire, rien sur la personne.
    trackEvent("Turnstile Sans Jeton", {
      props: { formulaire: action ?? "submit", motif: motifRef.current || "sans-reponse" },
    });
    return null;
  }, [action, reset]);

  return { token, widget, reset, blocked, attendreJeton };
}
