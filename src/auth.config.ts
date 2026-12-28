// Auth.js v5 — config Edge-safe (Sprint 15 / M8).
//
// Cette config est consommee par le middleware Next.js (Edge runtime).
// Elle ne doit PAS importer Prisma, ioredis, argon2 ou autres modules Node-only.
//
// La config complete avec Credentials provider vit dans `src/auth.ts`
// (importee uniquement par les route handlers + Server Actions, qui tournent
// en Node runtime).

import type { NextAuthConfig } from "next-auth";

import { heuresSessionMax } from "./lib/duree-session-admin";
import { regexConsole, segmentConsole } from "./lib/prefixe-admin";

// Lit ADMIN_URL_PREFIX depuis l'env au moment du module load (Edge runtime
// = même process pour toutes les requêtes). Auth.js v5 exige une string
// statique pour `pages.signIn` (pas une fonction), donc on la résout ici.
// Si l'env var change en cours de runtime (rare), un redéploiement est
// nécessaire — comportement attendu pour une URL de fingerprint admin.
// Production sans variable : segment sentinelle (aucune page ne l'écoute).
const adminUrlPrefix = segmentConsole();

/**
 * Durée du cookie : 30 jours d'inactivité, ou `ADMIN_SESSION_MAX_HEURES`. La
 * durée maximale depuis la connexion est contrôlée dans `auth-jeton-admin.ts`.
 */
const dureeSessionSecondes = (heuresSessionMax() ?? 30 * 24) * 60 * 60;

export const authConfig = {
  pages: {
    // Construit dynamiquement depuis ADMIN_URL_PREFIX au lieu de hardcoder
    // /fr/admin/login (qui pointait sur une route inexistante en prod où
    // le préfixe est propre à l'environnement). Bug latent : si Auth.js
    // redirigeait vers cette page (catch-all redirect avant authorized()),
    // l'utilisateur voyait un 404. Le callback authorized() ci-dessous
    // override la plupart des cas mais pas tous (server actions errors,
    // etc.).
    signIn: `/fr/${adminUrlPrefix}/login`,
    error: `/fr/${adminUrlPrefix}/login`,
  },
  session: {
    strategy: "jwt",
    maxAge: dureeSessionSecondes,
    updateAge: 24 * 60 * 60, // refresh JWT toutes les 24h
  },
  callbacks: {
    /**
     * Authorize callback — invoque par le middleware sur chaque request matchee.
     * Doctrine CLAUDE.md §14 : interface admin FR uniquement, mais on tolere
     * /en/<prefix>/* en redirigeant vers /fr/<prefix>/* (layout admin gere
     * la redirection finale).
     *
     * URL pattern : /{fr|en}/{ADMIN_URL_PREFIX}/...
     */
    authorized({ auth, request }) {
      const { nextUrl, headers } = request;
      const isLoggedIn = !!auth?.user;
      const adminSegment = segmentConsole();
      // `null` = console fermée (production sans variable) : aucune adresse n'est « console ».
      const adminRegex = regexConsole();
      const isOnAdmin = adminRegex?.test(nextUrl.pathname) ?? false;
      if (!isOnAdmin) return true; // hors admin = laisse passer (public site)

      const loginRegex = new RegExp(`^/(fr|en)/${adminSegment}/login/?$`);
      const isOnAuthPage = loginRegex.test(nextUrl.pathname);

      // Audit deploy-unstuck 2026-05-18 — fix admin crash "An unexpected
      // response was received from the server" (Next.js E394).
      // Audit profond 4 sub-agents confirme : Next.js issue #65394 OPEN.
      // Cause : Server Action POST se fait rediriger par middleware → réponse
      // 302 HTML au lieu de RSC payload → React fetchServerAction throw E394.
      //
      // 2 cas à gérer :
      //   - RSC prefetch GET (auto-prefetch Next 16 depuis page parent) :
      //     headers `RSC: 1` ou `Next-Router-Prefetch: 1`
      //     → return 200 vide (avoid 302 HTML)
      //   - Server Action POST (form submission, useActionState) :
      //     headers `Accept: text/x-component` + `Next-Action: <id>`
      //     → return 303 + `x-action-redirect` header (pattern officiel #65394)
      //
      // La navigation browser normale (HTML GET) continue à recevoir 302.
      const acceptHeader = headers.get("accept") ?? "";
      const isRscPrefetch =
        headers.get("rsc") === "1" || headers.get("next-router-prefetch") === "1";
      const isServerAction =
        !!headers.get("next-action") || acceptHeader.includes("text/x-component");

      // Redirection qui respecte les Server Actions et les préchargements RSC.
      const rediriger = (chemin: string) => {
        const target = new URL(chemin, nextUrl).toString();
        if (isServerAction) {
          return new Response(null, { status: 303, headers: { "x-action-redirect": target } });
        }
        if (isRscPrefetch) {
          return new Response(null, {
            status: 200,
            headers: { "content-type": "text/x-component" },
          });
        }
        return Response.redirect(target);
      };

      // Page login toujours laissée passer : c'est la page qui renvoie une session
      // VALIDE vers le tableau de bord. Ici le jeton n'est pas relu en base : un
      // jeton révoqué y tournerait en boucle entre les deux pages.
      if (isOnAuthPage) return true;

      // Double authentification obligatoire : ailleurs, seul l'écran d'activation répond.
      if (
        process.env["ADMIN_2FA_OBLIGATOIRE"] === "true" &&
        (auth?.user as { activation2FARequise?: boolean } | undefined)?.activation2FARequise
      ) {
        const activation = `/fr/${adminSegment}/2fa/setup`;
        return nextUrl.pathname === activation ? true : rediriger(activation);
      }

      // Toute autre page admin (incluant /2fa/setup, /, sub-routes) exige login
      if (!isLoggedIn) return rediriger(`/fr/${adminSegment}/login`);
      return true;
    },
    /**
     * JWT callback — invoque a chaque cycle (signIn, session refresh, update).
     * On enrichit le token avec les claims metier au signIn.
     */
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as { role?: string }).role;
        token["connecteLe"] = Date.now();
      }
      // Posée ici aussi : le proxy réécrit le cookie, la date y reste.
      if (token.id && typeof token["connecteLe"] !== "number") token["connecteLe"] = Date.now();
      return token;
    },
    /**
     * Session callback — projection du JWT vers la session UI.
     */
    session({ session, token }) {
      if (session.user && token) {
        session.user.id = token.id as string;
        (session.user as { role?: string }).role = token.role as string;
        (session.user as { activation2FARequise?: boolean }).activation2FARequise =
          token["activation2FARequise"] === true;
        (session.user as { versionSession?: number }).versionSession =
          typeof token["versionSession"] === "number" ? token["versionSession"] : 0;
      }
      return session;
    },
  },
  providers: [], // injecte dans src/auth.ts (Node runtime uniquement)
} satisfies NextAuthConfig;
