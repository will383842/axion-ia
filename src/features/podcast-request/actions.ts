// Server Action — demande publique de tournage podcast (`/podcast`).
//
// Calquée sur `submitReviewAction` / `submitJobApplicationAction` :
// rate-limit IP → honeypot → Turnstile → consentement RGPD → Zod → encryptPii →
// hashIp → prisma.create → notify() (Telegram).
//
// ⚠️ Offre GRATUITE, sans contrepartie ni lien avec l'achat d'une formation
// (décision Will 2026-07-21). Aucune logique commerciale ici : on enregistre un
// lead et on prévient Will, point.

"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";
import { prisma } from "@/lib/prisma";
import { syncFormSubmissionToCrm } from "@/server/crm-sync";
import { checkRateLimit } from "@/lib/rate-limit";
import { cleDeComptage } from "@/lib/client-ip-core";
import { marquerSource } from "@/lib/antispam-formulaires";
import { alerteNonVerifiee } from "@/server/antispam/alerte";
import { verifyTurnstile } from "@/lib/turnstile";
import { encryptPii } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { hashIp } from "@/lib/security/ip-hash";
import { getClientIp } from "@/lib/client-ip";
import { parseLocale } from "@/lib/schemas/locale";
import { notify } from "@/server/notifications";
import { enqueueEmail } from "@/server/queue/queues";
import { adminPath } from "@/lib/admin-path";
import { podcastRequestSchema } from "@/lib/schemas/podcast-request-schema";
import { lireLeurre } from "@/lib/security/nom-du-leurre";
import { MESSAGE_NON_GARDE, retenirEnvoiPiege } from "@/server/securite/envois-pieges";

const CONSENT_VERSION = "podcast-v1-2026-07-21";

/** Origines de lead acceptées (le flyer papier passe par `/qr/podcast?src=qr`). */
const ALLOWED_SOURCES = new Set(["form", "qr", "flyer"]);

export type PodcastRequestState = { ok: true; requestId: string } | { ok: false; error: string };

/** Hash IP tolérant : ne bloque JAMAIS la soumission si IP_HASH_SALT manque. */
function safeHashIp(ip: string): string | null {
  try {
    return hashIp(ip);
  } catch {
    return null;
  }
}

export async function submitPodcastRequestAction(
  _prev: PodcastRequestState,
  formData: FormData,
): Promise<PodcastRequestState> {
  const ip = await getClientIp();

  // 1. Anti-martèlement : compteur de TENTATIVES, large. La limite d'envois, plus bas, n'est
  // consommée que par une demande complète.
  const connexion = cleDeComptage(ip);
  const essais = await checkRateLimit(`podcast-request:essai:${connexion}`, {
    limit: 30,
    windowSec: 600,
  });
  if (!essais.allowed) return { ok: false, error: "Trop de tentatives. Réessayez plus tard." };

  // 2. Honeypot (bot → succès silencieux, on ne lui apprend rien)
  const leurre = lireLeurre(formData);
  if (leurre) {
    // Gardé et marqué « à vérifier », jamais jeté.
    if (!(await retenirEnvoiPiege("podcast", leurre, formData)))
      return { ok: false, error: MESSAGE_NON_GARDE };
    return { ok: true, requestId: "" };
  }

  // 3. Turnstile, souple : une vraie personne n'est jamais bloquée. Sans vérification, la demande
  // est enregistrée et marquée, sous une limite propre, sans accusé vers l'adresse saisie.
  const turnstileToken = formData.get("cf-turnstile-response") as string | null;
  const verifie = await verifyTurnstile(turnstileToken, ip).catch(() => false);

  // 4. Consentement RGPD obligatoire
  const consent = formData.get("consent") === "true" || formData.get("consent") === "on";
  if (!consent) return { ok: false, error: "Le consentement RGPD est requis." };

  // 5. Zod
  const parsed = podcastRequestSchema.safeParse({
    companyName: formData.get("companyName"),
    leaderName: formData.get("leaderName"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    city: formData.get("city"),
    postalCode: formData.get("postalCode"),
    activity: formData.get("activity"),
  });
  if (!parsed.success) {
    return { ok: false, error: "Champs invalides — vérifiez le formulaire." };
  }
  const d = parsed.data;
  const locale = parseLocale(formData.get("locale") ?? "fr");

  const rawSource = String(formData.get("source") ?? "form");
  const source = ALLOWED_SOURCES.has(rawSource) ? rawSource : "form";

  // Limite d'ENVOIS. Vérifié : par adresse exacte et large, plusieurs personnes d'une même
  // entreprise ne se gênent pas. Non vérifié : par connexion et serrée.
  const envois = await checkRateLimit(
    verifie ? `podcast-request:${ip}` : `podcast-request:non-verifie:${connexion}`,
    verifie ? { limit: 12, windowSec: 600 } : { limit: 5, windowSec: 3600 },
  );
  if (!envois.allowed) {
    return {
      ok: false,
      error:
        "Plusieurs demandes viennent d'être envoyées depuis cette connexion. Réessayez plus tard, ou écrivez à contact@axion-ia.com.",
    };
  }

  const userAgent = (await headers()).get("user-agent") ?? null;
  void userAgent; // conservé pour audit éventuel (non persisté en V1)

  try {
    // 6. Persistance — PII chiffrée au repos (AES-256-GCM).
    const created = await prisma.podcastRequest.create({
      data: {
        companyName: d.companyName,
        leaderName: encryptPii(d.leaderName),
        email: encryptPii(d.email),
        // D5-5-04 — sans cette empreinte, la ligne est INTROUVABLE par son
        // adresse : `email` est chiffre a IV aleatoire, donc aucune egalite SQL
        // ne peut l'atteindre. L'export art. 15 rendrait une liste vide et
        // l'effacement art. 17 toucherait zero ligne, tous deux en repondant
        // « succes ». Ecrite ICI, a la creation, sinon la colonne reste vide et
        // le correctif est decoratif.
        emailHash: hashEmailForLookup(d.email),
        phone: encryptPii(d.phone),
        city: d.city,
        postalCode: d.postalCode,
        activity: d.activity,
        locale,
        source: marquerSource(source, verifie),
        ipHash: safeHashIp(ip),
        consentVersion: CONSENT_VERSION,
      },
      select: { id: true },
    });

    // 6 bis. Synchro CRM (lot L2) — inerte tant que `CRM_SYNC_ENABLED` ≠ "true".
    await syncFormSubmissionToCrm({
      subjectRef: `site:podcast_request:${created.id}`,
      formType: "podcast",
      sourceSlug: "site-formulaire-podcast",
      person: { email: d.email, fullName: d.leaderName, phone: d.phone },
      company: { name: d.companyName, postcode: d.postalCode, city: d.city, sector: d.activity },
      consent: { version: CONSENT_VERSION, textRef: "podcast-form" },
      payload: { source, ...(verifie ? {} : { antispamNonVerifie: true }) },
    });

    // 7 bis. Accusé de réception au dirigeant (2026-08-13).
    // Ce formulaire — relayé par les QR des flyers papier — ne renvoyait RIEN.
    // Quelqu'un proposait son entreprise pour un tournage et n'entendait plus
    // jamais parler de nous. Meilleur effort : la demande est déjà en base, un
    // échec d'envoi ne doit pas la perdre.
    // Non vérifiée : l'adresse saisie peut être celle d'un tiers, aucun e-mail automatique.
    try {
      if (verifie) {
        await enqueueEmail("podcast-demande-recue", d.email, locale, {
          leaderName: d.leaderName,
          companyName: d.companyName,
          city: d.city,
        });
      }
    } catch (err) {
      console.error("[podcast-request] accusé de réception impossible :", err);
    }

    // 7. Notification Will — Telegram (groupe « Messages », détail complet
    // dans le salon dédié ; WhatsApp est coupé depuis le 14/11/2026).
    // Best-effort : une notif KO ne doit jamais perdre le lead déjà enregistré.
    try {
      const alerte = verifie
        ? { alerter: true, autresEnAttente: false }
        : await alerteNonVerifiee("podcast");
      const annonce: Parameters<typeof notify>[0] = {
        category: "PODCAST_REQUEST_SUBMITTED",
        payload: {
          requestId: created.id,
          companyName: d.companyName,
          leaderName: d.leaderName,
          contactEmail: d.email,
          contactPhone: d.phone,
          city: d.city,
          postalCode: d.postalCode,
          activityExcerpt: d.activity.slice(0, 200),
          source,
          locale,
          ...(verifie ? {} : { antispamNonVerifie: true as const }),
          ...(alerte.autresEnAttente ? { autresEnAttente: true as const } : {}),
        },
        dedupKey: created.id,
      };
      if (alerte.alerter) await notify(annonce);
    } catch (notifyErr) {
      Sentry.captureException(notifyErr, {
        tags: { action: "submitPodcastRequestAction", step: "notify" },
      });
    }

    revalidatePath(adminPath("fr", "podcast"));
    return { ok: true, requestId: created.id };
  } catch (err) {
    Sentry.captureException(err, {
      tags: { action: "submitPodcastRequestAction", locale },
    });
    return { ok: false, error: "Une erreur est survenue. Réessayez." };
  }
}
