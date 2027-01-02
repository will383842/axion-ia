/**
 * Portail stagiaire — Route Handler d'accès par token.
 *
 * URL : /{locale}/portail/acces/{token}
 * Méthode : GET
 *
 * Flux :
 *   1. Lit le token depuis les paramètres de route.
 *   2. Rate-limit par IP (10 tentatives / 60 s) — anti-brute-force. Fail-open si Redis indispo.
 *   3. Vérifie le token via `verifierToken` (timing-safe, non révoqué, non expiré).
 *   4. Échange le lien contre une session (REFONTE-524), pose SON jeton dans le cookie HttpOnly
 *      via `setPortailCookie`, puis ferme la session précédente du navigateur.
 *   5. Trace l'ouverture (P11, derrière `qualiopi.dossier_session.actif`, fail-soft).
 *   6. Redirige 302 vers /{locale}/portail/mon-espace SANS le token dans l'URL —
 *      ou vers la rubrique nommée par `?vers=` (table fermée `destination-acces`).
 *
 * Le cookie est posé ici (Route Handler) car Next.js n'autorise le set-cookie
 * que depuis des Route Handlers ou Server Actions — PAS depuis un Server Component.
 *
 * Robots : aucune meta nécessaire (route non-HTML).
 * Stub-aware : verifierToken retourne null si stub.invalid → 302 vers page d'erreur.
 *              checkRateLimit fail-open si Redis stub → aucune perturbation au build.
 */

import { type NextRequest, NextResponse } from "next/server";
import { verifierToken } from "@/server/qualiopi/portail/portail-service";
import { getPortailToken, setPortailCookie } from "@/server/qualiopi/portail/cookie";
import {
  estJetonDeSession,
  fermerSessionPortail,
  ouvrirSessionPortail,
} from "@/server/qualiopi/portail/session-portail";
import { cheminApresAcces } from "@/server/qualiopi/portail/destination-acces";
import { checkRateLimit } from "@/lib/rate-limit";
import { SITE_URL } from "@/lib/site-url";
import { ipDepuisEntetes } from "@/lib/client-ip";
import { origineOuverture } from "@/features/dossier-client/documents/partage";
import { tracerOuvertureEspace } from "@/server/qualiopi/portail/ouvertures-espace";
import { refuserSiLocaleInconnue } from "@/server/auth/garde-route-console";

/** Extrait l'IP réelle depuis les headers Cloudflare / proxy / fallback. */
function clientIp(req: NextRequest): string {
  return ipDepuisEntetes(req.headers);
}

interface RouteContext {
  params: Promise<{ locale: string; token: string }>;
}

export async function GET(request: NextRequest, { params }: RouteContext): Promise<NextResponse> {
  const { locale, token } = await params;
  const locInconnue = refuserSiLocaleInconnue(locale);
  if (locInconnue) return locInconnue;

  // 🔴 2026-08-23 — ORIGINE CANONIQUE, ET NON UNE VARIABLE FANTÔME.
  //
  // Cette ligne lisait `process.env["NEXT_PUBLIC_APP_URL"] ?? "https://axion-ia.com"`.
  // Or `NEXT_PUBLIC_APP_URL` n'était déclarée NULLE PART dans le dépôt — ni dans
  // les trois `.env*.example`, ni dans `ci.yml`, ni dans le schéma `env.ts` — et
  // trois modules la lisaient avec le MÊME repli codé en dur. Partout où elle
  // n'était pas posée à la main, l'URL produite pointait donc la PRODUCTION.
  //
  // Conséquence mesurée : le lien d'accès envoyé au stagiaire pointait
  // `https://axion-ia.com` quel que soit l'environnement. Correct en production,
  // faux partout ailleurs — et le parcours E2E du portail mesurait la production
  // au lieu du serveur sous test. En local il ne passait que parce qu'un
  // `.env.local` non versionné posait la variable ; en CI, non.
  //
  // 🔑 On ne DÉCLARE pas la variable manquante, on supprime le doublon :
  // `SITE_URL` (`@/lib/site-url`) est déjà l'origine canonique, validée par le
  // schéma (`env.ts:404`, défaut `http://localhost:3000`), déclarée dans les
  // trois `.env*.example` ET dans `ci.yml`, et munie de son propre filet de
  // sécurité en production. Un prédicat recopié diverge toujours : il n'y en a
  // plus qu'un.
  const baseUrl = SITE_URL;

  // ── Rate-limit anti-brute-force : 10 tentatives / 60 s par IP ─────────────
  const ip = clientIp(request);
  if (ip !== "unknown") {
    const rl = await checkRateLimit(`portail:acces:${ip}`, { limit: 10, windowSec: 60 });
    if (!rl.allowed) {
      // Trop de tentatives → redirection vers page d'erreur (pas de 429 HTML brut)
      return NextResponse.redirect(`${baseUrl}/${locale}/portail/acces-invalide`, { status: 302 });
    }
  }

  const refus = () =>
    NextResponse.redirect(`${baseUrl}/${locale}/portail/acces-invalide`, { status: 302 });

  // Seul un lien d'accès ouvre une session : un jeton de session dans l'adresse est refusé.
  if (estJetonDeSession(token)) return refus();

  // ── Vérification du token (timing-safe, non révoqué, non expiré) ──────────
  const result = await verifierToken(token);
  if (!result) return refus();

  let session: Awaited<ReturnType<typeof ouvrirSessionPortail>>;
  try {
    session = await ouvrirSessionPortail(token);
  } catch (err) {
    // Nom de l'erreur seul : un message d'erreur peut reprendre les valeurs de la requête.
    console.error("[portail] session non ouverte :", err instanceof Error ? err.name : "inconnue");
    return refus();
  }
  if (!session) return refus();

  // Poser le cookie HttpOnly avant la redirection. Le cookie porte la session, jamais le jeton du lien.
  const ancien = await getPortailToken();
  await setPortailCookie(session.jeton, session.expiresAt);
  if (ancien) await fermerSessionPortail(ancien);

  // Chantier QNC, P11 — trace de l'ouverture (éteint = aucune écriture). Fail-soft :
  // `tracerOuvertureEspace` ne lève jamais, l'accès ne dépend pas de la trace.
  await tracerOuvertureEspace(result.traineeId, origineOuverture(request.headers));

  // Redirection vers l'espace stagiaire SANS token dans l'URL
  const chemin = cheminApresAcces(request.nextUrl.searchParams);
  const response = NextResponse.redirect(`${baseUrl}/${locale}${chemin}`, {
    status: 302,
  });

  return response;
}
