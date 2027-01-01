// Next.js 16 proxy.ts — fusion i18n (next-intl) + auth (Auth.js v5) + CSP nonce.
//
// Next 16 a renomme `middleware.ts` → `proxy.ts` et n'autorise plus qu'un seul
// fichier. On enchaine donc :
//   1. Auth.js wrapper (verifie session JWT, redirige vers /admin/login si KO)
//   2. next-intl handler (resolution locale fr|en, rewrites, redirects)
//   3. CSP nonce + COEP (Sprint 24 / B1 + B2)
//
// Auth.js applique d'abord callbacks.authorized (dans `auth.config.ts`), qui
// laisse passer les routes publiques et redirige uniquement les /admin/*.
// Ensuite handleI18nRouting traite la locale, puis on pose les headers
// securite (CSP avec nonce, COEP).
//
// Edge runtime — aucun import Node-only autorise (pas de Prisma, ioredis, etc).

import NextAuth from "next-auth";
import createIntlMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest, type NextFetchEvent } from "next/server";
import { authConfig } from "./auth.config";
import { routing } from "./i18n/routing";
import {
  buildCspHeader,
  estHoteDeBouclage,
  generateNonce,
  isStrictCspPath,
  isEmbedPath,
  isLectureEmailPath,
} from "./lib/csp";
import { CACHE_COURT_APPEL, peutRecevoirLeCacheCourtAppel } from "./lib/http/cache-court-appel";
import { cheminMalEncode, reponseEncodageInvalide } from "./lib/http/encodage-url";
import { reponseMaintenance } from "@/lib/maintenance/reponse";
// « Voir en tant que » — module PUR (Web Crypto seulement).
import {
  ENTETE_METHODE_EMPRUNT,
  attesterMethode,
  estCheminEmprunt,
} from "./features/apporteurs-reseau/emprunt/methode-requete";
import { isEnLocaleDisabled, mapEnToFr } from "./lib/i18n/en-to-fr-redirect";
import { redirectionCommuniqueRetire } from "./lib/presse/communiques-retires";
import { redirectionPourRetire } from "./lib/refonte/pour-retires";
import { redirectionAuditRetire } from "./lib/refonte/audit-retires";
import { resolveLegacyRedirect } from "./lib/legacy-redirects";
import {
  cheminSansPrefixeFrDouble,
  cibleDesReglesPermanentes,
} from "./lib/redirections/prefixe-fr";
import { cheminRedirectionGalerie } from "./lib/galerie/redirections-g9-3";
import { cibleRedirectionPaginationBlog } from "./lib/blog/redirection-pagination";
import { cibleRedirectionSeo } from "./lib/seo/redirections-edge";
import { cheminVisibilite } from "./lib/visibilite-redirections";
import { cheminContenus } from "./lib/contenus-redirections";
import { reponseGoneSiRetiree } from "./lib/videos/retirees-edge";
import { marquerArticleRetire } from "./lib/content/articles-retires-edge";
import { isNoindexStubRoute } from "./lib/seo-noindex-routes";
import { verifyFormateurSession } from "./lib/formateur-session";
import { FORMATEUR_COOKIE_NAME } from "./server/formateur/routes";
import { RESSOURCES_COOKIE_NAME } from "./server/ressources/routes";
// Portail stagiaire — module PUR (aucun import Node : ni `next/headers`, ni Prisma).
// Volontairement placé sous `server/portail/` et NON sous la zone qualiopi : c'est
// exactement où vivent ses deux frères ci-dessus. Ainsi la proxy ne référence aucun
// symbole qualiopi et reste scannée par `pnpm qualiopi:isolation-check`.
// Import RELATIF comme ses deux voisins — pas d'alias.
import { regexConsole, segmentConsole } from "./lib/prefixe-admin";
import { PORTAIL_COOKIE_NAME, localeSiPortailProtege } from "./server/portail/routes";
// Espace client entreprise (ADR 0086) : module PUR lui aussi.
import {
  CHEMIN_DEMANDER,
  COOKIE_SESSION as COOKIE_ESPACE_CLIENT,
  ENTETES_ESPACE_CLIENT,
  CSP_PIECE,
  estEspaceClient,
  estPieceEspaceClient,
  exigeSessionEspaceClient,
} from "./server/espace-client/routes";
// Aperçu d'un contenu à relire (iframe de la console) : module PUR.
import { ENTETES_APERCU_CONTENU, estApercuContenu } from "./lib/apercu-contenu";
// Tour France IA — interrupteur et porte d'aperçu, modules PURS (Web Crypto seulement).
import { TOUR_PUBLIC } from "./features/tour-de-france/visibilite";
import {
  COOKIE_APERCU,
  ENTETES_TOUR_FERME,
  verdictDeLaPorte,
} from "./features/tour-de-france/porte";

// 3. En-têtes de sécurité (CSP per-path + COEP toujours + X-* OWASP), posés sur
// la réponse d'une page. Extraits du pipeline le 2026-10-25 pour que la landing du
// Tour France IA (règle 0-TDF), qui ne passe pas par next-intl, reçoive
// EXACTEMENT les mêmes — comportement des autres routes inchangé.
export function poserEnTetesDeSecurite(req: NextRequest, response: Response, nonce: string): void {
  const strict = isStrictCspPath(req.nextUrl.pathname);
  // Route d'embed widget → framable partout (frame-ancestors *) + pas de
  // X-Frame-Options DENY (sinon le navigateur refuse l'iframe quoi qu'en dise
  // la CSP). next.config.ts exclut aussi ce chemin de son X-Frame-Options.
  const embed = isEmbedPath(req.nextUrl.pathname);
  // 🔴 2026-08-22 — `upgrade-insecure-requests` casse les prefetch RSC quand le
  // site est servi en HTTP nu (build de production en CI). Chromium n'upgrade
  // pas une requête directe vers `http://localhost`, mais il upgrade la CIBLE
  // D'UNE REDIRECTION — et les gardes Edge du pipeline en émettent. Sur une origine
  // de bouclage la directive n'a aucune valeur de sécurité : on l'omet là, et
  // seulement là. Le critère est l'HÔTE, jamais le schéma : derrière Coolify le
  // dernier saut est en clair, et gater sur le schéma la retirerait EN PROD.
  const origineBouclage = estHoteDeBouclage(
    req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.hostname,
  );
  // Lecture plein écran d'un e-mail enregistré (I0b-3) : la route pose la même CSP
  // (`buildCspHeader({ lectureEmail })`) ; on la rend ici à l'identique, (dans Next 16.3.1 les en-têtes du
  // proxy et de `next.config` l'emportent sur ceux de la route).
  // 🔴 Next 16.3.1 : un en-tête posé ICI l'emporte sur celui de la route
  // (`router-server.js` pose `resHeaders` avant le handler ; `send-response.js` n'ajoute
  // un en-tête de la route que s'il est absent). C'est donc ce bloc qui protège le corps.
  const lectureEmail = isLectureEmailPath(req.nextUrl.pathname);
  // Aperçu de relecture : framé par la console, même origine seulement.
  const apercuContenu = estApercuContenu(req.nextUrl.pathname);
  response.headers.set(
    "Content-Security-Policy",
    buildCspHeader({
      nonce,
      strict,
      embed,
      origineBouclage,
      lectureEmail,
      ...(apercuContenu ? { memeOrigine: true } : {}),
    }),
  );
  // COEP `unsafe-none` site-wide (audit Calendly 2026-07-07).
  //
  // Historique : on posait `credentialless` partout, puis `unsafe-none` sur le
  // SEUL chemin `/appel` (PR 182) pour que l'iframe credentialée Calendly
  // reçoive ses cookies. Ce correctif ne tenait QUE sur un chargement direct
  // ou un F5 de /appel — car COEP est une propriété du DOCUMENT, fixée à sa
  // création réseau. En navigation SPA (next/link), aucun nouveau document
  // n'est créé : la page d'arrivée (ex. accueil, servie en `credentialless`)
  // garde sa COEP, et l'iframe Calendly injectée ensuite est chargée SANS
  // credentials → « calendly.com n'autorise pas la connexion ». D'où le bug
  // INTERMITTENT « il faut F5 » : F5 recharge le document → `unsafe-none`.
  //
  // `credentialless` n'apportait AUCUN bénéfice réel ici : `crossOriginIsolated`
  // exige COOP same-origin + COEP, mais AUCUN code n'utilise SharedArrayBuffer
  // ni `crossOriginIsolated` (grep = 0). On supprime donc l'isolation inutile
  // et on pose `unsafe-none` PARTOUT — strictement plus permissif que
  // `credentialless`, donc sans risque de régresser l'incident require-corp de
  // 2026-05-09 (Plausible/Turnstile/fonts). Les embeds tiers credentialés
  // (Calendly, Stripe, YouTube) fonctionnent alors quel que soit le mode de
  // navigation (SPA ou chargement direct).
  response.headers.set("Cross-Origin-Embedder-Policy", "unsafe-none");
  // Audit 2026-05-15 P1-16 — X-* OWASP headers explicites en defense-in-depth.
  // CSP `frame-ancestors 'none'` couvre déjà le clickjacking côté navigateurs
  // modernes, mais X-Frame-Options: DENY garantit le comportement sur les
  // browsers legacy + scanners de sécurité (OWASP ZAP) qui le checkent.
  response.headers.set("X-Content-Type-Options", "nosniff");
  // X-Frame-Options DENY partout SAUF la route d'embed (qui doit être framable).
  if (!embed) response.headers.set("X-Frame-Options", "DENY");
  // Lecture plein écran d'un e-mail : l'URL contient le préfixe secret de la console.
  response.headers.set(
    "Referrer-Policy",
    lectureEmail ? "no-referrer" : "strict-origin-when-cross-origin",
  );
  if (apercuContenu) {
    for (const [cle, valeur] of Object.entries(ENTETES_APERCU_CONTENU)) {
      response.headers.set(cle, valeur);
    }
  }
  // Espace client : jamais en cache, jamais indexé, et aucun Referer (le chemin d'accès porte un jeton).
  if (estEspaceClient(req.nextUrl.pathname)) {
    for (const [cle, valeur] of Object.entries(ENTETES_ESPACE_CLIENT)) {
      response.headers.set(cle, valeur);
    }
    if (estPieceEspaceClient(req.nextUrl.pathname)) {
      response.headers.set("Content-Security-Policy", CSP_PIECE);
    }
  }
  // Permissions-Policy minimaliste : on bloque les capabilities qu'on n'utilise
  // pas pour réduire la surface d'attaque + les warnings Lighthouse.
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), interest-cohort=(), payment=(self), usb=(), magnetometer=(), accelerometer=(), gyroscope=()",
  );
  // Forward le nonce sur la response aussi pour tooling (ex. browser ext audit).
  response.headers.set("x-nonce", nonce);

  // 3bis. X-Robots-Tag HTTP pour stubs pSEO anti-doorway (HCU 2024).
  //
  // RESSUSCITÉ de `middleware.ts` racine (audit indexation 2026-07-31) : ce
  // fichier était du CODE MORT — Next 16 ne charge les conventions
  // middleware/proxy que depuis `src/`, or il vivait à la racine du projet.
  // Le header n'a donc JAMAIS été servi en prod malgré son commentaire
  // « divise le coût crawl budget par ~5 ».
  //
  // Doublonne le `<meta robots noindex>` posé par `generateMetadata()` côté
  // Server Component. Le header HTTP permet à Googlebot de voir le `noindex`
  // SANS rendre le HTML complet → gain crawl budget sur les stubs pSEO
  // (villes non pilotes, services×ville sans copy dédiée). `follow` préservé
  // pour que le link juice traverse les stubs vers les pages pilotes et les
  // hubs. Whitelist edge-safe : `lib/seo-noindex-routes.ts` (superset sûr,
  // sync test `seo-noindex-routes.test.ts` — jamais de noindex sur une page
  // indexable). Header statique par URL → aucun impact cache CDN.
  if (
    isNoindexStubRoute(req.nextUrl.pathname, {
      VILLES_PORTE_QUALITE_ACTIVE: process.env.VILLES_PORTE_QUALITE_ACTIVE,
    })
  ) {
    response.headers.set("X-Robots-Tag", "noindex, follow");
  }

  // 3ter. Attribution UTM — le proxy NE POSE PLUS le cookie `axion_utm`.
  // Décision de Will (2026-10-26) : ce cookie rattache une campagne à un
  // rendez-vous nominatif, il n'est pas strictement nécessaire, donc il ne se
  // dépose qu'APRÈS le consentement. C'est la bannière qui, après « Accepter »,
  // envoie les utm_* de l'adresse courante à `POST /api/utm-consent`.
  // L'attribution d'un rendez-vous pris dans la même visite n'en dépend pas :
  // /appel relit les utm_* dans l'URL (`PARAMS_SUIVI`).
  //
  // ⚠️ Les cookies `axion_ref_city`/`axion_ref_region` du middleware mort ne
  // sont PAS portés non plus : les poser sur chaque page ville (GET public sans
  // query) remettrait un `Set-Cookie` sur toute la surface pSEO → Cloudflare
  // repasserait en BYPASS (cf. bloc « Crawl perf ⭐ » ci-dessous).
}

const handleI18nRouting = createIntlMiddleware(routing);
const { auth } = NextAuth(authConfig);

/** Règle 0ter : `/devenir-commercial-ia/<ville>` → la page France (sauf le formulaire). */
function redirectionDevenirCommercial(pathname: string): string | null {
  const m = pathname.match(/^\/(fr|en)\/devenir-commercial-ia\/([^/]+)\/?$/);
  return m && m[2] !== "candidature" ? `/${m[1]}/devenir-commercial-ia` : null;
}

/** Cache court : une 301 sans en-tête reste des mois dans le navigateur, l'annulation serait sans effet. */
function poserCacheAnnulable(req: NextRequest, res: NextResponse): void {
  // Session ouverte : Auth.js ajoute son cookie renouvelé à cette réponse, jamais en cache partagé.
  const session = req.cookies.getAll().some((c) => /session-token/i.test(c.name));
  res.headers.set(
    "Cache-Control",
    session ? "private, no-store" : "public, max-age=300, s-maxage=300",
  );
}

/**
 * Destination finale d'un chemin `/fr/…` nettoyé : les redirections que le site appliquerait à
 * l'adresse sans préfixe double, enchaînées d'avance. Même ordre que le site : `next.config`
 * d'abord, puis les règles du proxy. `annulable` : la chaîne passe par une redirection SEO.
 */
function destinationFinaleFr(chemin: string, req: NextRequest): { url: URL; annulable: boolean } {
  const en = isEnLocaleDisabled();
  let url = new URL(chemin.replace(/(?<=.)\/$/, ""), req.url);
  url.search = req.nextUrl.search;
  let annulable = false;
  // Borne : une boucle de règles ne doit jamais bloquer le proxy.
  for (let saut = 0; saut < 5; saut += 1) {
    const p = url.pathname;
    let cible =
      cibleDesReglesPermanentes(p) ??
      redirectionCommuniqueRetire(p) ??
      redirectionPourRetire(p) ??
      redirectionAuditRetire(p);
    if (!cible) {
      cible = cibleRedirectionSeo(p, req.method, en);
      if (cible) annulable = true;
    }
    cible ??= cheminRedirectionGalerie(p);
    // La pagination du blog rend ses paramètres elle-même (sans `page`).
    const pagination = cible ? null : cibleRedirectionPaginationBlog(p, url.searchParams, en);
    cible ??= pagination ?? redirectionDevenirCommercial(p);
    if (!cible) break;
    const suivante = new URL(cible, url);
    if (!pagination && !suivante.search) suivante.search = url.search;
    url = suivante;
  }
  return { url, annulable };
}

const authPipeline = auth(async (req) => {
  // 0-fr. `/fr/fr/…` et `/FR/…` → 301 en UN saut jusqu'à la destination finale.
  //   Avant toutes les autres règles ; `/en/*` (cf. règle 0) et `/fr/*` ne sont pas concernés.
  {
    const chemin = cheminSansPrefixeFrDouble(req.nextUrl.pathname);
    if (chemin) {
      const { url, annulable } = destinationFinaleFr(chemin, req);
      const res = NextResponse.redirect(url, 301);
      if (annulable) poserCacheAnnulable(req, res);
      return res;
    }
  }

  // 0-presse. Communiqués retirés (16/12) : 301 vers la salle de presse de la même langue, jamais de 404.
  //   Placé AVANT la règle 0 : en EN désactivé, `/en/press/<slug>` va droit à `/fr/presse` (un seul saut).
  //   Vaut pour l'interrupteur `presse-communique` sur ancienne comme sur nouvelle (aucune lecture de REFONTE).
  {
    const destPresse = redirectionCommuniqueRetire(req.nextUrl.pathname);
    if (destPresse) {
      const cible = isEnLocaleDisabled() ? mapEnToFr(destPresse) : destPresse;
      return NextResponse.redirect(new URL(cible, req.url), 301);
    }
  }

  // 0-pour. Pages « L'IA pour <public> » retirées (22/12) : 301 vers l'accueil de la même langue, jamais de 404.
  //   Placé AVANT la règle 0 : en EN désactivé, `/en/pour/<slug>` va droit à `/fr` (un seul saut).
  {
    const destPour = redirectionPourRetire(req.nextUrl.pathname);
    if (destPour) {
      const cible = isEnLocaleDisabled() ? mapEnToFr(destPour) : destPour;
      return NextResponse.redirect(new URL(cible, req.url), 301);
    }
  }

  // 0-audit. Niveau d'audit retiré (22/12) : 301 vers la page de l'audit de la même langue, jamais de 404.
  //   Placé AVANT la règle 0 : en EN désactivé, `/en/audit/<slug>` va droit à `/fr/audit` (un seul saut).
  {
    const destAudit = redirectionAuditRetire(req.nextUrl.pathname);
    if (destAudit) {
      const cible = isEnLocaleDisabled() ? mapEnToFr(destAudit) : destAudit;
      return NextResponse.redirect(new URL(cible, req.url), 301);
    }
  }

  // 0-seo. Redirections 301 validées à l'écran (K10). ÉTEINT par défaut (`SEO_REDIRECTIONS_ENABLED`) : aucun
  //   appel, aucun effet. Liste en mémoire, relue en arrière-plan (`lib/seo/redirections-edge.ts`).
  //   Placé AVANT la règle 0 : `/en/blog/x` et `/blog/x` vont droit à l'arrivée (un seul saut).
  {
    const destSeo = cibleRedirectionSeo(req.nextUrl.pathname, req.method, isEnLocaleDisabled());
    if (destSeo) {
      const res = NextResponse.redirect(new URL(destSeo + req.nextUrl.search, req.url), 301);
      poserCacheAnnulable(req, res);
      return res;
    }
  }

  // 0. EN locale disabled (2026-05-16) — 301 redirect /en/* → /fr/équivalent.
  //    Toggle via Coolify env var `EN_LOCALE_ENABLED=true` pour réactiver.
  //    Voir AGENTS.md « EN re-enable procedure ».
  //
  //    Pourquoi ce check est en tête : on évite que next-intl middleware
  //    traite la requête /en/* (qui déclenche un bug 307 self-loop avec
  //    pathnames mappés FR↔EN — voir issue interne 2026-05-16). Le redirect
  //    301 prend précédence sur tout le reste.
  if (isEnLocaleDisabled()) {
    const path = req.nextUrl.pathname;
    if (path === "/en" || path.startsWith("/en/")) {
      const frPathBrut = mapEnToFr(path);
      // GSC-13 : `/en/fr/…` donnerait `/fr/fr/…`. La règle 0-fr s'applique d'avance (un seul saut).
      const sansDouble = cheminSansPrefixeFrDouble(frPathBrut);
      if (sansDouble) {
        const { url, annulable } = destinationFinaleFr(sansDouble, req);
        const res = NextResponse.redirect(url, 301);
        if (annulable) poserCacheAnnulable(req, res);
        return res;
      }
      // G9-3 : un doublon de galerie part directement vers sa fiche juste (un seul saut).
      const frPath = cheminRedirectionGalerie(frPathBrut) ?? frPathBrut;
      const dest = new URL(frPath + req.nextUrl.search, req.url);
      return NextResponse.redirect(dest, 301);
    }
  }

  // 0-galerie (G9-3). Images de la galerie en double : 301 vers la fiche juste,
  //   jamais de 404. Placé après la règle 0 (EN → FR, qui traite déjà /en/*) et
  //   avant 0a-bis / 0bis pour garantir un seul saut.
  {
    const destGalerie = cheminRedirectionGalerie(req.nextUrl.pathname);
    if (destGalerie) {
      return NextResponse.redirect(new URL(destGalerie + req.nextUrl.search, req.url), 301);
    }
  }

  // 0-blog. `/blog?page=N` (N ≥ 2) → `/blog/page/N` sans recopier `page` (cf. lib/blog/redirection-pagination.ts).
  {
    const destBlog = cibleRedirectionPaginationBlog(
      req.nextUrl.pathname,
      req.nextUrl.searchParams,
      isEnLocaleDisabled(),
    );
    if (destBlog) return NextResponse.redirect(new URL(destBlog, req.url), 301);
  }

  // 0a. Racine `/` → 301 (permanent) vers `/fr`. next-intl émet un 307 (temporaire)
  //     sur la racine ; or `/` est l'URL la plus crawlée et EN est désactivé →
  //     defaultLocale toujours `fr`. Un 307 fait re-crawler `/` en boucle (Google
  //     re-teste les redirections temporaires) → gaspillage de crawl budget. Le 301
  //     consolide définitivement vers `/fr` (audit indexation 2026-06-17).
  if (req.nextUrl.pathname === "/") {
    return NextResponse.redirect(new URL(`/fr${req.nextUrl.search}`, req.url), 301);
  }

  // 0-TDF. Landing du Tour France IA (2026-10-25) — `/tour-france-ia`, SANS
  //   préfixe de langue (adresse imprimée dans les posts réseau). Elle vit hors de
  //   `[locale]` (`src/app/tour-france-ia/`) : elle ne passe donc NI par 0a-bis
  //   NI par 0bis (qui la 301 vers `/fr/tour-france-ia`, qui n'existe pas), NI
  //   par next-intl.
  //
  //   Si `TOUR_PUBLIC` est faux (Tour refermé ; il est ouvert depuis le 2026-10-25) : 404 texte brut, `no-store`, `noindex`,
  //   sauf cookie d'aperçu valide (`features/tour-de-france/porte.ts`). Ouvert :
  //   la page passe normalement. Dans les deux cas où elle passe, elle reçoit les
  //   en-têtes de sécurité de toute page (`poserEnTetesDeSecurite`).
  //   Garde : `src/app/tour-france-ia/__tests__/le-tour-est-ouvert.spec.ts`.
  {
    const verdict = await verdictDeLaPorte({
      pathname: req.nextUrl.pathname,
      ouvert: TOUR_PUBLIC,
      cookie: req.cookies.get(COOKIE_APERCU)?.value,
      jeton: process.env.TOUR_APERCU_JETON,
    });
    // Page éteinte : 301 vers la Journée IA (réversible : `TOUR_PUBLIC = true`).
    if (verdict === "refuser") {
      return NextResponse.redirect(new URL("/fr/journee-ia", req.url), 301);
    }
    if (verdict !== "hors-tour") {
      const nonce = generateNonce();
      req.headers.set("x-nonce", nonce);
      const response = NextResponse.next({ request: { headers: req.headers } });
      poserEnTetesDeSecurite(req as unknown as NextRequest, response, nonce);
      if (verdict === "apercu") {
        for (const [cle, valeur] of Object.entries(ENTETES_TOUR_FERME)) {
          response.headers.set(cle, valeur);
        }
      }
      return response;
    }
  }

  // 0a-ter. 410 Gone — famille fantôme `/ia-<ville>` (audit GSC 2026-08-01).
  //
  //   Les buckets GSC « Introuvable (404) » et « Erreur serveur (5xx) » sont
  //   dominés par des CENTAINES d'URLs `/fr/ia-<ville>` (ia-paris, ia-caen…).
  //   Ce motif n'a JAMAIS existé dans ce codebase (vérifié : aucune route, rien
  //   dans l'historique git, rien dans llms.txt/llms-full.txt). Signature d'un
  //   MIROIR EXTERNE du site (copieur type HTTrack — mêmes listes GSC : URLs
  //   suffixées `-1/-2/-3` comme `contact-1`, `appel-2`) dont les liens mangés
  //   pointent vers le domaine réel.
  //
  //   Un 404 laisse Google re-tester ces URLs pendant des mois ; le 410 signale
  //   « définitivement disparu » → purge rapide de l'index + arrêt des re-crawls
  //   (économie directe de budget de crawl). Périmètre STRICT : premier segment
  //   (après locale éventuelle) commençant par `ia-` — aucune route légitime ne
  //   matche (vérifié routing.ts + arborescence app/). Les suffixes `-N` du même
  //   miroir ne sont PAS traités : des slugs villes légitimes finissent en -N
  //   (bassens-73, valence-82…), un motif générique serait dangereux.
  //
  //   `Cache-Control` public : CF cache la réponse, l'origin n'est plus tapée.
  {
    const m = req.nextUrl.pathname.match(/^\/(?:(?:fr|en)\/)?ia-[a-z0-9-]+\/?$/);
    if (m) {
      return new NextResponse("Gone", {
        status: 410,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=86400, s-maxage=604800",
        },
      });
    }
  }

  // 0a-quater. 410 Gone — vidéo du site RETIRÉE (lot W2, ADR 0070, décision D6).
  //   Périmètre strict : `/fr|en/videos/<slug>`. La liste des slugs retirés vient d'une
  //   route publique, en mémoire 5 min ; liste injoignable → on laisse passer (la page
  //   rend alors son 404 noindex). Cf. src/lib/videos/retirees-edge.ts.
  {
    const gone = await reponseGoneSiRetiree(req.nextUrl.pathname);
    if (gone) return new NextResponse(gone.body, gone);
  }

  // 0a-bis. Aplatissement des chaînes de redirection legacy (audit indexation 2026-06-17).
  //   Un ancien slug NON-préfixé créait une chaîne à 2 sauts :
  //     `/interventions` → (0bis ajoute /fr) `/fr/interventions` → (next.config) `/fr/formations`.
  //   On résout ici DIRECTEMENT vers la cible finale en UN SEUL 301. La carte vit dans
  //   `lib/legacy-redirects` (miroir des redirections figées de next.config). Si aucun
  //   match → fall-through vers 0bis (préfixage `/fr` normal, comportement inchangé).
  //   NB : les formes PRÉFIXÉES (`/fr/interventions`) restent gérées en 1 saut par next.config.
  {
    const path = req.nextUrl.pathname;
    const firstSeg = path.split("/")[1] ?? "";
    if (firstSeg !== "fr" && firstSeg !== "en") {
      const target = resolveLegacyRedirect(path);
      if (target) {
        return NextResponse.redirect(new URL(`/fr${target}${req.nextUrl.search}`, req.url), 301);
      }
    }
  }

  // 0bis. Force 301 (permanent) au lieu du 307 (temporary) émis par next-intl
  //       pour les routes sans préfixe locale (`/a-propos`, `/galerie`, etc.).
  //       Audit GSC 2026-05-28 D-6 (`_AUDIT/GSC-INDEXATION-2026-05-28`) — le 307
  //       garde l'URL source dans l'index Google plus longtemps (« Page avec
  //       redirection » section GSC = 39 URLs partiellement expliquées). Le 301
  //       signale « permanent » et accélère l'absorption.
  //
  //       Heuristique : tout pathname qui (1) commence par `/` autre chose
  //       que `/fr` ou `/en`, (2) n'est pas une asset/sitemap/api/manifest/icon
  //       (matcher filter le fait déjà), (3) n'est pas la racine `/` (next-intl
  //       gère la racine via redirect to defaultLocale). On préfixe avec `/fr`.
  //
  //       Exclusions explicites : `_next`, `api`, `.well-known`, etc. — déjà
  //       écartées par le `matcher` config en bas du fichier. Donc ici on a
  //       seulement des routes publiques type `/a-propos`, `/contact`, etc.
  {
    const path = req.nextUrl.pathname;
    const firstSeg = path.split("/")[1] ?? "";
    const isLocalePrefixed = firstSeg === "fr" || firstSeg === "en";
    const isRoot = path === "/" || path === "";
    if (!isLocalePrefixed && !isRoot) {
      const dest = new URL(`/fr${path}${req.nextUrl.search}`, req.url);
      return NextResponse.redirect(dest, 301);
    }
  }

  // 0ter. Recrutement commercial — une seule page indexée (page France). Toute
  //       URL /devenir-commercial-ia/<ville> (héritage des anciennes pages ville,
  //       ou liens de pubs) fait un 301 vers la page France. Seule exception :
  //       /candidature (formulaire). Évite tout 404 et concentre l'autorité.
  {
    const page = redirectionDevenirCommercial(req.nextUrl.pathname);
    if (page) return NextResponse.redirect(new URL(page + req.nextUrl.search, req.url), 301);
  }

  // 0quater. Espace formateur (passwordless, 2026-06-13) — garde de session.
  //   Protège `/espace-formateur/*` SAUF la connexion (`/espace-formateur/connexion`
  //   et la route de vérif `/espace-formateur/connexion/<token>`). Vérification
  //   Edge-safe du cookie signé HMAC (src/lib/formateur-session.ts) ; le check
  //   `Trainer.actif` (révocation) se fait côté Node via requireFormateur().
  //   Pas d'appel DB ici (Edge runtime).
  {
    const m = req.nextUrl.pathname.match(/^\/(fr|en)\/espace-formateur(\/.*)?$/);
    if (m) {
      const sub = m[2] ?? "";
      const isConnexion = sub === "/connexion" || sub.startsWith("/connexion/");
      // 2026-09-03 — réponse à une proposition de mission par le lien de
      // l'e-mail : `/espace-formateur/mission/<jeton>`. Le jeton signé vaut
      // identité pour ce seul geste (même doctrine que l'émargement par lien) ;
      // exiger la connexion ici ferait échouer le formateur au premier clic,
      // depuis son téléphone, sans cookie. La page ne montre rien de plus que
      // l'e-mail, et le serveur revérifie le jeton avant d'écrire.
      const isMission = sub.startsWith("/mission/");
      if (!isConnexion && !isMission) {
        const token = req.cookies.get(FORMATEUR_COOKIE_NAME)?.value;
        const session = token
          ? await verifyFormateurSession(token, "formateur")
          : { ok: false as const };
        if (!session.ok) {
          const dest = new URL(`/${m[1]}/espace-formateur/connexion`, req.url);
          return NextResponse.redirect(dest);
        }
      }
    }
  }

  // 0quinquies. Espace ressources (passwordless, 2026-06-13) — même garde Edge
  //   que l'espace formateur (cookie signé HMAC partagé), pour commerciaux +
  //   formateurs. Protège `/espace-ressources/*` sauf `/connexion`.
  {
    const m = req.nextUrl.pathname.match(/^\/(fr|en)\/espace-ressources(\/.*)?$/);
    if (m) {
      const sub = m[2] ?? "";
      const isConnexion = sub === "/connexion" || sub.startsWith("/connexion/");
      if (!isConnexion) {
        const token = req.cookies.get(RESSOURCES_COOKIE_NAME)?.value;
        const session = token
          ? await verifyFormateurSession(token, "ressources")
          : { ok: false as const };
        if (!session.ok) {
          const dest = new URL(`/${m[1]}/espace-ressources/connexion`, req.url);
          return NextResponse.redirect(dest);
        }
      }
    }
  }

  // 0sexies. Portail stagiaire — garde de session Edge (audit certif X3, 2026-07-26).
  //
  //   AVANT ce bloc, `/fr/portail/mon-espace` répondait 200 à un visiteur SANS
  //   cookie : le refus était un `return <AccesRefuse/>` dans le Server Component.
  //   Or dans l'App Router, un composant qui RETOURNE du JSX produit toujours un
  //   rendu réussi — il n'existe aucun moyen d'y fixer le statut HTTP. Le portail
  //   était donc le SEUL espace privé du site dont le contrôle d'accès vivait dans
  //   le rendu et pas ici. C'est cette singularité qu'on supprime.
  //
  //   ⚠️ Contrairement à 0quater/0quinquies, le cookie portail est un jeton OPAQUE
  //   validé en base, PAS un jeton signé HMAC : l'Edge ne peut donc tester que sa
  //   PRÉSENCE, jamais sa validité (aucun appel Prisma possible en Edge runtime).
  //   C'est suffisant pour ce qu'on ferme ici — un scanner n'a aucun cookie. Le cas
  //   « cookie présent mais expiré » reste traité dans la page, qui garde son message.
  //
  //   ⚠️ GET/HEAD seulement, et c'est délibéré : les Server Actions du portail
  //   POSTent sur l'URL de la page elle-même. Un 307 CONSERVE la méthode — garder
  //   aussi les POST rejouerait l'action sur `/portail/demander-acces`. Rien n'est
  //   perdu côté sécurité : chaque action s'authentifie seule via
  //   `resolveTraineeIdFromCookie` (server/actions/qualiopi/portail.ts:86).
  //
  //   ⚠️ `emarger/[token]` est VOLONTAIREMENT hors du motif (voir portail/routes.ts) :
  //   son jeton est dans le CHEMIN et le stagiaire arrive par e-mail SANS cookie.
  //   L'y inclure casserait l'émargement en entier.
  {
    const localePortail = localeSiPortailProtege(req.nextUrl.pathname);
    if (
      localePortail &&
      (req.method === "GET" || req.method === "HEAD") &&
      !req.cookies.get(PORTAIL_COOKIE_NAME)?.value
    ) {
      const dest = new URL(`/${localePortail}/portail/demander-acces`, req.url);
      // 307 (défaut de `NextResponse.redirect`) et surtout PAS 301/308 : la réponse
      // dépend de l'état de session. Une redirection permanente serait mémorisée par
      // le navigateur et enfermerait le stagiaire hors de son espace APRÈS connexion.
      const res = NextResponse.redirect(dest);
      // Même raison côté CDN : cette réponse varie selon le cookie. Sans en-tête, une
      // règle « cache everything » Cloudflare pourrait la servir à un stagiaire
      // authentifié — et le verrouiller dehors sans qu'aucun code ne soit en cause.
      res.headers.set("Cache-Control", "private, no-store");
      return res;
    }
  }

  // 0octies. Espace client entreprise (ADR 0086, lot L4) : une page de l'espace demandée SANS cookie de
  //   session rend « demander un lien », sous la même adresse. L'Edge ne juge que la présence du cookie ;
  //   la page relit la session en base. RÉÉCRITURE et non redirection : tant que l'espace est fermé, la
  //   page rendue répond 404, et rien ne trahit qu'il existe. GET/HEAD : les POST se gardent eux-mêmes.
  if (
    exigeSessionEspaceClient(req.nextUrl.pathname) &&
    (req.method === "GET" || req.method === "HEAD") &&
    !req.cookies.get(COOKIE_ESPACE_CLIENT)?.value
  ) {
    const nonce = generateNonce();
    req.headers.set("x-nonce", nonce);
    // Posé d'ordinaire par next-intl, que cette réécriture ne traverse pas.
    req.headers.set("X-NEXT-INTL-LOCALE", "fr");
    const res = NextResponse.rewrite(new URL(CHEMIN_DEMANDER, req.url), {
      request: { headers: req.headers },
    });
    poserEnTetesDeSecurite(req as unknown as NextRequest, res, nonce);
    return res;
  }

  // 0septies. Anciens écrans de la console → onglets de « Visibilité » (lot C3) : VRAI 308, émis avant
  //   tout rendu (les `loading.tsx` de la console empêchent `permanentRedirect` d'en émettre un).
  //   GET/HEAD seulement. Le bloc ne dépend pas de la session : la destination applique ses gardes.
  if (req.method === "GET" || req.method === "HEAD") {
    const destVisibilite = cheminVisibilite(req.nextUrl.pathname, segmentConsole());
    if (destVisibilite) {
      const res = NextResponse.redirect(new URL(destVisibilite, req.url), 308);
      // Page de console : jamais servie par un cache partagé.
      res.headers.set("Cache-Control", "private, no-store");
      return res;
    }
  }

  // 0septies-bis. Anciens écrans du générateur → console contenus. 307 et non 308 : un 308 est gardé
  //   par le navigateur, difficile à annuler. GET/HEAD seulement (formulaires et actions intacts) ;
  //   `?ancien=1` garde l'ancien écran. Retour arrière : retirer ce bloc.
  if (req.method === "GET" || req.method === "HEAD") {
    const destContenus = cheminContenus(
      req.nextUrl.pathname,
      req.nextUrl.searchParams,
      segmentConsole(),
    );
    if (destContenus) {
      const res = NextResponse.redirect(new URL(destContenus, req.url), 307);
      res.headers.set("Cache-Control", "private, no-store");
      return res;
    }
  }

  // 1. Génère un nonce et l'expose à la requête via `x-nonce` AVANT que
  //    next-intl process la requête, pour que les Server Components qui
  //    appellent `cspNonce()` voient le bon header.
  const nonce = generateNonce();
  // Mutation in-place du Headers — Edge runtime garantit la propagation du
  // header request vers les RSC quand intl rewrite/next sans transformer
  // les headers explicitement.
  req.headers.set("x-nonce", nonce);

  // 1bis. Signal "route admin" pour le layout `[locale]/layout.tsx`.
  //    Le shell admin V2 a déjà son propre header/sidebar (AdminTopbar +
  //    AdminSidebarNav). Sans ce header, le layout racine rendait le Header
  //    public marketing (orange) AU-DESSUS de la console admin — pollution
  //    visuelle confirmée sur prod 2026-05-20.
  //    Le secret `ADMIN_URL_PREFIX` reste côté Edge runtime (jamais exposé
  //    au bundle client), donc utiliser un header propagé est la seule
  //    approche compatible.
  const adminPathRegex = regexConsole();
  if (adminPathRegex?.test(req.nextUrl.pathname)) {
    req.headers.set("x-admin-route", "1");
    // Propage le pathname courant aux Server Components admin (via `headers()`).
    // Les layouts à onglets (documents-interventions, contacts) dérivent l'onglet
    // actif de `x-pathname` ; sans lui ils retombaient sur `referer` (URL
    // précédente en nav SPA, souvent absente au refresh) → onglet surligné faux.
    req.headers.set("x-pathname", req.nextUrl.pathname);
  }

  // 2. Run intl (locale resolution + rewrites)
  const response = handleI18nRouting(req as unknown as NextRequest);

  // 3. Securite headers (CSP per-path + COEP toujours + X-* OWASP).
  if (response) poserEnTetesDeSecurite(req as unknown as NextRequest, response, nonce);
  // 4. Article de blog RETIRÉ : petite page autonome en 410, jamais mise en cache. Placé après les
  //    redirections, qui gardent la priorité. N'attend aucune lecture.
  return response && marquerArticleRetire(req.nextUrl.pathname, req.method, response);
});

// ── Crawl perf ⭐ (audit indexation 2026-06-17) — DÉBLOCAGE DU CACHE CDN ──────────
// Auth.js pose `__Host-authjs.csrf-token` + `__Secure-authjs.callback-url` sur
// CHAQUE réponse, et il les ajoute APRÈS l'exécution du handler ci-dessus (le
// wrapper `auth()` enveloppe le handler). Un `delete` à l'intérieur du handler ne
// les retire donc pas (confirmé en prod : seul `NEXT_LOCALE`, posé par next-intl
// dans le handler, disparaissait). Cloudflare refuse de cacher toute réponse portant
// `Set-Cookie` → `cf-cache-status: BYPASS` sur 100 % du HTML → Googlebot tape
// l'origine à froid (~900-1600 ms) → Google bride le crawl rate.
//
// Solution : on enveloppe le pipeline auth dans une fonction EXTERNE qui nettoie la
// réponse FINALE (après qu'Auth.js a posé ses cookies). On retire les Set-Cookie des
// pages PUBLIQUES (GET, hors admin + espaces authentifiés) mais on PRÉSERVE le cookie
// de session (`*session-token*`) → les admins connectés gardent leur session, et le
// login admin (route non strippée) garde son csrf. Les requêtes anonymes / Googlebot
// n'ont pas de session-token → réponse SANS Set-Cookie → cacheable à l'edge.
//
// `try/catch` fail-safe : un échec de strip ne doit JAMAIS casser la réponse — pire
// cas, on retombe sur le comportement actuel (BYPASS). proxy.ts s'exécutant à chaque
// requête, c'est la garantie anti-régression site-wide.
const STRIP_AUTH_SPACE = /^\/(fr|en)\/(espace-formateur|espace-ressources|mes-donnees)(\/|$)/;

export default async function proxy(req: NextRequest, ev: NextFetchEvent) {
  // Adresse mal encodée (`%E9`, `%C3%28`, `%2`) : 400, jamais 5xx. Placé avant tout
  // le reste ; une adresse bien encodée (accentuée ou non) n'est pas touchée, et la
  // logique /en/* (301 vers /fr) s'applique ensuite telle quelle.
  if (cheminMalEncode(req.nextUrl.pathname)) return reponseEncodageInvalide();
  // R16 : `MAINTENANCE_SITE="true"` (éteint par défaut) → 503 « revenez plus tard », sauf console.
  const maintenance = reponseMaintenance(req.nextUrl);
  if (maintenance) return maintenance;
  // « Voir en tant que » (B1, audit de sécurité du 2026-12-11) : sur l'espace emprunté, on ÉCRASE
  // l'en-tête interne de méthode avec une attestation signée de `req.method`, puis on rend la main
  // SANS rien d'autre (ni Auth.js, ni next-intl, ni redirection : la route est hors `[locale]`, ses
  // en-têtes viennent de `next.config.ts`). Le serveur classe l'écriture sur cette méthode, que le
  // client ne peut pas choisir à la place d'un en-tête. Seules les adresses de l'emprunt passent
  // ici (second motif du `matcher`) ; le dossier d'un apporteur, lui, reste hors du proxy.
  if (estCheminEmprunt(req.nextUrl.pathname)) {
    const entetes = new Headers(req.headers);
    entetes.delete(ENTETE_METHODE_EMPRUNT);
    const attestation = await attesterMethode(req.method);
    if (attestation !== null) entetes.set(ENTETE_METHODE_EMPRUNT, attestation);
    return NextResponse.next({ request: { headers: entetes } });
  }
  const res = await (
    authPipeline as unknown as (r: NextRequest, e: NextFetchEvent) => Promise<Response | undefined>
  )(req, ev);
  try {
    if (res && req.method === "GET") {
      const pathname = req.nextUrl.pathname;
      const isAdminRoute = regexConsole()?.test(pathname) ?? false;
      if (
        !isAdminRoute &&
        !STRIP_AUTH_SPACE.test(pathname) &&
        typeof res.headers.getSetCookie === "function"
      ) {
        const setCookies = res.headers.getSetCookie();
        if (setCookies.length > 0) {
          res.headers.delete("set-cookie");
          // Réinjecte UNIQUEMENT le cookie de session (préserve les sessions connectées) ;
          // retire csrf/callback/NEXT_LOCALE qui bloquent le cache CDN. `axion_utm`
          // n'est plus réinjecté : il ne se pose qu'après consentement, par
          // `POST /api/utm-consent` (cf. 3ter), jamais sur une page.
          for (const cookie of setCookies) {
            if (/session-token/i.test(cookie)) {
              res.headers.append("set-cookie", cookie);
            }
          }
        }
      }
    }
  } catch {
    // fail-safe — ne jamais casser la réponse pour un strip de cookie.
  }
  // Cache court de /fr/appel (`APPEL_CACHE_COURT`, éteint). Posé ici, avant le rendu : Next
  // n'écrase pas un `Cache-Control` déjà présent. `x-middleware-set-cookie` : copie interne du
  // cookie de next-intl que Next réémet en `Set-Cookie` sur cette page dynamique, même après le
  // nettoyage ci-dessus ; il faut retirer les deux.
  if (
    res &&
    res.status === 200 &&
    !res.headers.has("location") &&
    peutRecevoirLeCacheCourtAppel(req)
  ) {
    res.headers.set("Cache-Control", CACHE_COURT_APPEL);
    res.headers.delete("set-cookie");
    res.headers.delete("x-middleware-set-cookie");
  }
  return res;
}

export const config = {
  // Tout sauf API publiques + assets statiques + sitemap/robots/llms/manifest/icons.
  // Without `manifest\.webmanifest` exclusion, the i18n middleware rewrites
  // /manifest.webmanifest to /fr/manifest.webmanifest which does not exist
  // (Next.js manifest is root-level via app/manifest.ts), producing a HTML 404
  // that the browser fails to parse as JSON ("Manifest: Syntax error" in
  // DevTools). Same fix already applied for sitemap/robots/llms.
  // `icon` and `apple-icon` are similarly root-only generated routes.
  matcher: [
    // ALL `api/*` routes are root-mounted (no locale variants exist under
    // [locale]/api/* in this project), so the i18n middleware must never
    // touch them. Otherwise Auth.js (api/auth/*), admin exports
    // (api/admin/*/export), GDPR export (api/gdpr-export/*),
    // unsubscribe (api/unsubscribe), indexnow webhook (api/indexnow),
    // healthz (api/healthz), vitals (api/vitals), etc. all 307-redirect
    // to /fr/api/* and break externally-signed callbacks (Auth.js
    // CredentialsSignin throw, IndexNow Bing rejected, unsubscribe link
    // 307→200 instead of action, RGPD export form silently failing…).
    //
    // Discovered live during M9 admin first sign-in 2026-05-10 by
    // observing 307 → location: https://axion-ia.com/fr/api/auth/callback/credentials.
    // Audit then revealed 4 more API routes silently broken by the same
    // middleware bug.
    //
    // Special files (manifest, robots, sitemap, icons, opengraph) and
    // static asset extensions are also excluded — same rationale: no
    // locale variants.
    // `.*\\.txt$` exclut TOUT fichier .txt à la racine — couvre robots.txt,
    // llms.txt, et la clé IndexNow `/<key>.txt` (servie depuis /public/, le
    // proto IndexNow exige racine sans préfixe locale). Sans cette
    // exclusion, le middleware redirige `/3a5c32d22b04f1430690cc33eaec6be9.txt`
    // → `/fr/3a5c32d22b04f1430690cc33eaec6be9.txt` → 404.
    // `\.well-known/` exclu : RFC 9116 security.txt, ai-policy.json (2026
    // emerging), futurs `.well-known/*` doivent rester ROOT (pas de prefix
    // locale). Sans cette exclusion, middleware rewrite `/.well-known/x` →
    // `/fr/.well-known/x` → 404 (pas de route locale variant).
    // `medias/` exclu (vidéos du site, lot W1) : fichiers du studio servis par une
    // règle Cloudflare (`/medias/*` → R2). Si la règle tombe, la requête ne doit pas
    // partir dans next-intl (redirection `/fr/medias/...` absurde) : l'origine répond
    // 404. Verrou : tests/unit/ci/proxy-exclut-medias.spec.ts.
    // `widget/` exclu : le loader public du widget offres d'emploi
    // (`/public/widget/offres-emploi.js`) est un asset racine SANS préfixe
    // locale. Sans cette exclusion, le redirect 0bis le 301 vers
    // `/fr/widget/offres-emploi.js` (404) → le format script de l'embed casse.
    // `qr/` exclu : redirection publique des QR dynamiques (src/app/qr/[slug]/route.ts),
    // route racine NON localisée qui émet elle-même son 302. Sans exclusion, la
    // règle 0bis 301 `/qr/x` → `/fr/qr/x` (404 + fige la cible dans les caches).
    // `rdv(?:/|$)` exclu : lien personnel de réservation d'une déclaration (src/app/rdv/[[...code]]/route.ts), même doctrine que `c/`.
    // `c(?:/|$)` exclu : lien stable du QR des cartes de visite (src/app/c/[[...code]]/route.ts),
    // même doctrine que `qr/` : route racine NON localisée qui émet elle-même son 302 et ses en-têtes.
    // Le « / » (ou la fin du chemin) est obligatoire : `/contact`, `/carrieres`, `/cgv` restent filtrés.
    // `.html` exclu : un fichier .html ne peut venir que de /public/ — aucune
    // route Next ne se termine par cette extension. Sans l'exclusion, le
    // middleware préfixe la locale et `/catalogue/index.html` (le catalogue à
    // feuilleter, cible d'un QR imprimé) part dans le routeur puis en 404,
    // alors que le PDF voisin passe. Constaté en prod le 2026-08-16.
    // `.vcf` exclu : la fiche contact `/williams-jullin.vcf`
    // (src/app/williams-jullin.vcf/route.ts) est la cible du QR imprimé sur la
    // carte de visite. Route racine, aucune variante localisée. Sans
    // l'exclusion, la règle 0bis 301 vers `/fr/williams-jullin.vcf` → 404, et
    // les cartes déjà distribuées ne mènent plus nulle part.
    //
    // 🔴 `maintenance` exclu (2026-08-21) — NEUVIÈME occurrence du même défaut,
    // et la liste ci-dessus en est le procès-verbal. `src/app/maintenance/page.tsx`
    // est la SEULE route de page hors segment `[locale]` du projet. Sans cette
    // exclusion, la règle 0bis 301 `/maintenance` → `/fr/maintenance`, qui n'existe
    // pas : mesuré en production le 2026-08-21,
    //     GET /maintenance → 301 → https://axion-ia.com/fr/maintenance → 404.
    // La page de maintenance était donc INATTEIGNABLE — et elle ne sert qu'au
    // moment précis où l'on n'a ni le temps ni les moyens de la déboguer.
    //
    // Trouvée par le harnais E2E, qui l'a signalée comme « requête en échec » sur
    // une route de sa propre liste. Personne ne l'ouvre en temps normal : c'est
    // exactement le genre de page qu'aucune relecture ne va vérifier.
    // `questionnaire/` exclu (2026-10-01) : le questionnaire de cadrage EN LIGNE
    // (`src/app/questionnaire/[id]/[jeton]/`), page racine hors `[locale]` comme
    // `maintenance`. Sans l'exclusion, la règle 0bis la 301 vers
    // `/fr/questionnaire/…` (404) et le lien de l'e-mail du client ne mène nulle
    // part. Ses en-têtes de sécurité (CSP, `no-store`, `Referrer-Policy: same-origin`) sont posés
    // par `next.config.ts`, puisque ce proxy ne la voit plus. Garde :
    // `src/app/questionnaire/__tests__/le-lien-du-questionnaire-reste-joignable.spec.ts`.
    // 🔴 2026-09-05 — CONTOURNEMENT D'AUTHENTIFICATION, referme ici.
    //
    // Les deux alternatives d'extension ci-dessous portaient `.*\\.ext$`, donc TOUT
    // chemin — y compris `/fr/<prefixe-admin>/...`. Or `callbacks.authorized`
    // (src/auth.config.ts) est la SEULE verification d'authentification du perimetre
    // admin : le layout ne fait qu'un `notFound()` sur le prefixe, plus un controle
    // de role qui, de son propre commentaire, « ne se declenche que sur une session
    // existante ». Sauter ce middleware, c'est entrer sans cle.
    //
    // Mesure en production, sans cookie, avec contre-temoin :
    //     /fr/<prefixe>/qualiopi/stagiaires/temoin-inexistant       -> 302 /login
    //     /fr/<prefixe>/qualiopi/stagiaires/temoin-inexistant.png   -> 200
    //     /fr/admin-zzzzzzzzzzzz/.../temoin-inexistant.png          -> 404
    // Et sur `submissions/[id]`, la reponse 200 portait un `NEXT_REDIRECT` vers la
    // redirection METIER de la page : elle s'etait executee. 48 des 309 pages de la
    // console n'ont pas de garde propre. Rien n'a fuite — les identifiants sont des
    // cuid — mais c'est une propriete des VALEURS, pas une garde. La prochaine page
    // ajoutee avec un identifiant lisible ouvre la porte, et rien ne rougirait.
    //
    // 🔑 LE CORRECTIF NE S'APPUIE PAS SUR LE NOM DU PREFIXE ADMIN. `ADMIN_URL_PREFIX`
    //    est declare `z.string().min(1).optional()` : rien ne l'oblige a commencer
    //    par `admin-`. Et Next exige un `matcher` statiquement analysable, donc on ne
    //    peut pas l'y interpoler. Un correctif cale sur ce litteral se rouvrirait en
    //    silence au premier changement de prefixe.
    //
    //    On s'appuie sur ce qui est vrai PAR CONSTRUCTION : ces exclusions visent des
    //    fichiers RACINE — `robots.txt`, `ai.txt`, `llms.txt`, la cle IndexNow,
    //    `/williams-jullin.vcf`, `/catalogue/index.html`, tout `/public/`. Aucune
    //    n'est localisee, et verification faite, aucune route sous `[locale]` ne se
    //    termine par l'une de ces extensions. Un chemin localise qui finit par une
    //    extension est donc soit une route applicative — qui DOIT passer par le
    //    middleware — soit un 404. `(?!(?:fr|en)/)` refuse l'exclusion a ces
    //    chemins-la, et referme le trou pour TOUTES les routes localisees, pas
    //    seulement l'admin.
    //
    // ⚠️ Les DEUX alternatives sont corrigees : `.txt` portait exactement le meme
    //    trou que les images. N'en traiter qu'une laisserait la porte entrouverte.
    // `guide-reseau` exclu (lot S2, 2026-11-08) : la page « Recevoir le guide »
    // (`src/app/guide-reseau/`), racine hors `[locale]` comme le questionnaire. Sans l'exclusion, la
    // règle 0bis la 301 vers `/fr/guide-reseau?…` (404) et le lien envoyé en message privé ne mène
    // nulle part. Le motif `guide-reseau(?:/|$)` couvre la page elle-même (`/guide-reseau?j=…`, sans
    // barre) ET ses sous-chemins (`/guide-reseau/envoyer`), mais PAS un voisin (`/guide-reseaux`).
    // En-têtes posés par `next.config.ts`.
    // `refonte/` exclu (refonte 2027) : feuilles de style STATIQUES `public/refonte/*.css` (nav, socle, pages),
    // liées en `/refonte/...`. Le motif d'extension ne couvre pas `.css` ; sans l'exclusion, la règle 0bis les
    // 301 vers `/fr/refonte/...` qui rend du HTML (type MIME refusé) : la page s'affiche SANS CSS.
    // `refonte/` avec la barre : `/refonte-x` reste filtré.
    // `document/` exclu (ADR 0063, 2026-10-01) : lien public d'une page envoyée
    // au client (`src/app/document/[id]/[jeton]/route.ts`), route racine hors
    // `[locale]`. Sans l'exclusion, la règle 0bis la 301 vers `/fr/document/…`
    // (404). Ses en-têtes sont posés par la route et par `next.config.ts`.
    // `/documents-x` reste couvert (la barre fait partie du motif).
    // `apporteur/dossier/` exclu (2026-10-05) : le dossier en ligne d'un apporteur du
    // réseau (`src/app/apporteur/dossier/[id]/[jeton]/`), page racine hors `[locale]`
    // comme le questionnaire. Sans l'exclusion, la règle 0bis la 301 vers
    // `/fr/apporteur/dossier/…` (404). En-têtes posés par `next.config.ts`.
    // `/fr/apporteurs…` reste couvert (le motif exige `apporteur/dossier/` en tête).
    // `formateur/dossier/` exclu (lot L5, formateurs indépendants) : même raison, même
    // en-têtes (`next.config.ts`). `/fr/formateurs` et `/fr/espace-formateur/…` restent
    // couverts (le motif exige `formateur/dossier/` en tête).
    "/((?!api/|refonte/|widget/|qr/|c(?:/|$)|rdv(?:/|$)|videos/|medias/|questionnaire/|guide-reseau(?:/|$)|document/|apporteur/dossier/|formateur/dossier/|maintenance|_next/static|_next/image|favicon\\.ico|sitemap|opengraph-image|twitter-image|manifest\\.webmanifest|ai-policy\\.json$|\\.well-known/|^icon$|^apple-icon$|(?!(?:fr|en)/).*\\.txt$|(?!(?:fr|en|tour-france-ia)/).*\\.(?:png|jpg|jpeg|svg|webp|avif|ico|woff2|woff|pdf|html|vcf)$).*)",
    // « Voir en tant que » (B1, 2026-12-11) : SEULE partie de `apporteur/dossier/` que le proxy
    // voit, pour attester la méthode HTTP (branche de tête de `proxy`, qui rend la main aussitôt).
    // Le lien personnel d'un apporteur reste exclu par le motif ci-dessus.
    "/apporteur/dossier/:id/voir-en-tant-que",
    "/apporteur/dossier/:id/voir-en-tant-que/:path*",
  ],
};
