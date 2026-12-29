/**
 * Webhook Calendly — livraison instantanée des réservations (2026-08-09).
 *
 * ⚠️ CETTE ROUTE EST INERTE PAR DÉFAUT, ET C'EST VOULU.
 *
 * Les abonnements webhook Calendly exigent un plan **Standard** minimum
 * (~12 €/mois) ; le plan gratuit n'y a pas droit. Tant que Will n'a pas
 * souscrit, `CALENDLY_WEBHOOK_SIGNING_KEY` est absent et cette route répond 200
 * sans rien faire. Le sondage BullMQ (≤ 60 s) reste alors le chemin nominal.
 *
 * Le jour où l'abonnement est pris :
 *   1. `pnpm calendly:webhook:subscribe` — crée l'abonnement, affiche la clé.
 *   2. Poser `CALENDLY_WEBHOOK_SIGNING_KEY` dans Coolify (application WEB).
 *   3. La route s'active seule. Latence : ~2 s au lieu de ~60 s.
 *
 * POURQUOI CETTE ROUTE NE PERSISTE RIEN ELLE-MÊME
 * -----------------------------------------------
 * Elle ne crée aucune ligne et n'émet aucune notification directement : elle
 * appelle `discoverNewCalendlyEvents()` / `refreshUpcomingCalendlyEvents()`,
 * exactement les fonctions que le worker appelle déjà.
 *
 * C'est un choix, pas un raccourci. Réimplémenter ici la création de ligne et
 * l'alerte donnerait un SECOND chemin d'écriture à maintenir en parallèle du
 * premier — deux façons de fabriquer un `CalendlyEvent`, deux formats de
 * `dedupKey`, et la certitude qu'ils divergeront. En déléguant :
 *
 *   · une réservation vue par le webhook ET par le sondage ne produit qu'une
 *     ligne (contrainte UNIQUE sur `invitee_uri`) et qu'une alerte (la clé de
 *     dédup Redis est la même, puisque c'est le même code qui l'émet) ;
 *   · le webhook peut être activé ou coupé sans rien changer d'autre ;
 *   · il n'y a qu'un seul endroit où corriger un bug d'enrichissement.
 *
 * Coût : 2 à 3 appels API Calendly par livraison. Négligeable devant le quota
 * de 60 requêtes/minute.
 */

import type { NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { verifyCalendlySignature } from "@/server/calendly/webhook-signature";
import { discoverNewCalendlyEvents } from "@/server/calendly/discover";
import { refreshUpcomingCalendlyEvents } from "@/server/calendly/refresh";
import { enrichCalendlyEvent } from "@/server/calendly/enrich";
import { prisma } from "@/lib/prisma";
import { LIGNE_NON_EFFACEE } from "@/server/calendly/ligne-non-effacee";
import { invaliderCreneaux } from "@/server/calendly/revalider-creneaux";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashIp } from "@/lib/security/ip-hash";
import { notify } from "@/server/notifications";
import { ipDepuisEntetes } from "@/lib/client-ip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Taille maximale acceptée — un webhook Calendly pèse quelques kilo-octets. */
const MAX_BODY_BYTES = 128 * 1024;

/** Temps maximal attendu pour l'enrichissement ciblé avant de passer au sondage. */
const ENRICHISSEMENT_CIBLE_MAX_MS = 3000;

/**
 * Enrichit LA ligne que le webhook désigne, avant le sondage général.
 *
 * Le sondage ne regarde que les `MAX_PER_RUN` (25) rendez-vous à venir les plus proches : sur un
 * agenda plus chargé, l'annulation d'un rendez-vous éloigné n'était pas vue, et la ligne restait
 * « scheduled » — donc rappelée à une personne qui avait annulé. Mesuré par essai de bout en bout
 * (30 rendez-vous à venir). Best-effort : une panne ici ne doit rien casser, le sondage rattrape.
 */
async function enrichirLaLigneVisee(body: unknown): Promise<void> {
  const payload =
    body && typeof body === "object"
      ? (body as { payload?: Record<string, unknown> }).payload
      : null;
  if (!payload || typeof payload !== "object") return;
  const lire = (k: string) => (typeof payload[k] === "string" ? (payload[k] as string) : null);
  // `invitee.canceled` : `uri` est celle de l'invitee ; `invitee_no_show.created` : `uri` est celle de
  // l'absence, l'invitee est dans `invitee`.
  const uris = [lire("invitee"), lire("uri")].filter((u): u is string => !!u && u.length < 500);
  if (uris.length === 0) return;
  try {
    const ligne = await prisma.calendlyEvent.findFirst({
      where: {
        inviteeUri: { in: uris },
        // Une ligne effacée (RGPD) ne doit jamais être re-remplie par l'enrichissement. En Prisma
        // `not` écarte aussi les NULL : on les garde explicitement (comme `refresh.ts`).
        ...LIGNE_NON_EFFACEE,
      },
      select: { id: true },
    });
    if (ligne) {
      // Borné : le webhook doit répondre vite ; le sondage qui suit rattrape ce qui traîne.
      let minuterie: ReturnType<typeof setTimeout> | undefined;
      const butoir = new Promise<void>((resolve) => {
        minuterie = setTimeout(resolve, ENRICHISSEMENT_CIBLE_MAX_MS);
      });
      try {
        await Promise.race([enrichCalendlyEvent(ligne.id, { notifier: "apres-reponse" }), butoir]);
      } finally {
        clearTimeout(minuterie);
      }
    }
  } catch (e) {
    Sentry.captureException(e);
  }
}

export async function POST(req: NextRequest): Promise<Response> {
  const signingKey = process.env.CALENDLY_WEBHOOK_SIGNING_KEY?.trim();

  // Non configuré → 200 muet. Un 404 ou un 500 ferait désabonner Calendly au
  // bout de quelques échecs consécutifs ; un 200 laisse l'abonnement en vie si
  // quelqu'un l'a créé avant de poser la clé.
  if (!signingKey) {
    return Response.json({ ok: true, skipped: "not_configured" });
  }

  // Garde-fou de volume, AVANT toute vérification cryptographique : inutile de
  // calculer un HMAC sur un corps de 50 Mo envoyé par n'importe qui.
  const declaredLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return new Response("payload_too_large", { status: 413 });
  }

  const ip = ipDepuisEntetes(req.headers);
  const rl = await checkRateLimit(`calendly-webhook:${ip}`, { limit: 60, windowSec: 60 });
  if (!rl.allowed) return new Response("rate_limited", { status: 429 });

  // 🔴 `text()` et surtout PAS `json()` : la signature porte sur les octets
  // exacts. Cf. `webhook-signature.ts`.
  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return new Response("unreadable_body", { status: 400 });
  }
  if (rawBody.length > MAX_BODY_BYTES) {
    return new Response("payload_too_large", { status: 413 });
  }

  const verdict = verifyCalendlySignature(
    rawBody,
    req.headers.get("Calendly-Webhook-Signature"),
    signingKey,
  );
  if (!verdict.ok) {
    // Une signature invalide sur un endpoint public, c'est soit une clé
    // désynchronisée après rotation, soit quelqu'un qui tente sa chance. Les
    // deux méritent d'être vus — mais l'alerte est plafonnée par le
    // `rateLimitPerHour` de la catégorie, sinon un scanner ferait 1000 alertes.
    // Une alerte par quart d'heure : le plafond horaire de la catégorie est partagé, des
    // fausses signatures en série ne doivent pas masquer les autres alertes de sécurité.
    const alerte = await checkRateLimit("calendly-webhook-alerte-signature", {
      limit: 1,
      windowSec: 900,
    });
    if (alerte.allowed) {
      void notify({
        category: "SECURITY_ALERT",
        payload: {
          kind: "calendly_webhook_signature_invalid",
          // IP hachée et pas en clair : une alerte de sécurité n'a pas besoin de
          // l'adresse elle-même pour être exploitable, seulement de savoir si
          // c'est toujours la même source. Cohérent avec le reste du projet
          // (`lib/security/ip-hash.ts`, registre RGPD).
          details: { reason: verdict.reason, ipHash: hashIp(ip) ?? "unknown" },
        },
      });
    }
    return new Response("invalid_signature", { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return new Response("invalid_json", { status: 400 });
  }

  const eventType =
    body && typeof body === "object" && typeof (body as { event?: unknown }).event === "string"
      ? (body as { event: string }).event
      : null;

  try {
    if (eventType === "invitee.created") {
      // Couvre AUSSI le déplacement : Calendly émet un `invitee.created` portant
      // `old_invitee` quand un invité change de créneau. `discover` crée la
      // nouvelle ligne, et le `refresh` qui suit constate l'annulation de
      // l'ancienne — le couple d'alertes est donc correct sans cas particulier ici.
      await discoverNewCalendlyEvents(Date.now(), { notifier: "apres-reponse" });
    } else if (eventType === "invitee.canceled" || eventType === "invitee_no_show.created") {
      // `invitee_no_show.created` = l'hôte a coché « Mark as no-show ». Même
      // traitement qu'une annulation : le refresh re-interroge l'invitee, y lit
      // `no_show`, pose le statut et émet l'évènement CRM. Sans cette ligne, la
      // déclaration n'arrivait qu'au prochain sondage — ou jamais, si elle
      // tombait hors de la fenêtre de rattrapage.
      //
      // `invitee_no_show.deleted` (l'hôte se ravise) n'est VOLONTAIREMENT pas
      // traité : `enrich.ts` refuse de rétrograder un statut terminal, donc le
      // rejouer ne produirait rien. Rétablir un rendez-vous déclaré absent reste
      // un geste de console.
      await enrichirLaLigneVisee(body);
      await refreshUpcomingCalendlyEvents({ notifier: "apres-reponse" });
    } else {
      // Type inconnu (Calendly en ajoute au fil du temps) : 200 pour ne pas
      // provoquer de désabonnement, mais on le dit.
      return Response.json({ ok: true, ignored: eventType ?? "unknown" });
    }
  } catch (e) {
    // On ne renvoie PAS 500 : Calendly réessaie, et un échec transitoire côté
    // base produirait une tempête de rejeux. Le sondage rattrapera de toute façon
    // sous 60 s — c'est tout l'intérêt de garder les deux chemins.
    Sentry.captureException(e);
    return Response.json({ ok: false, error: "processing_failed" });
  }

  // 🔴 SANS CES DEUX LIGNES, /appel VENDAIT UN CRÉNEAU DÉJÀ PRIS pendant un
  // quart d'heure. Mesuré le 2026-08-26 : 13 min de décalage entre la fermeture
  // du créneau chez Calendly et sa disparition du site. L'étiquette existait
  // depuis l'ADR 0038, annoncée « permet une invalidation à la réservation » —
  // mais aucun appelant ne l'invoquait, ni ici ni ailleurs. Le visiteur qui
  // cliquait un créneau périmé n'était pas refusé : Calendly lui ouvrait le
  // formulaire complet (nom, e-mail, téléphone, trois questions) et ne le
  // rejetait qu'au bouton de confirmation, sur la seule page de conversion du
  // site.
  //
  // Ici on est dans un handler de route Next : le contexte de requête existe,
  // donc l'invalidation directe fonctionne (contrairement à un worker BullMQ,
  // qui doit passer par `api/internal/revalidate` — cf. le cron du worker de
  // sondage, qui couvre le cas que ce webhook NE PEUT PAS voir : un rendez-vous
  // posé à la main dans Google Agenda, pour lequel Calendly ne notifie personne).
  //
  // Pas de purge Cloudflare : `/appel` répond `no-store` et sort en
  // `cf-cache-status: BYPASS` (relevé le 2026-08-26), il n'y a pas de copie
  // d'edge à invalider.
  invaliderCreneaux("webhook");

  return Response.json({ ok: true, event: eventType });
}
