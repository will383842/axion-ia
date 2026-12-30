// Server Action — dépôt public SPONTANÉ d'un avis client (multipart + photo facultative).
// L'écriture est dans `creer-avis.ts` (partagée avec l'arrivée par lien à jeton).
// Garde-fous : débit par IP / leurre / Turnstile / consentement / Zod.
//
// ⚠️ MODÉRATION : l'avis est créé en `status = "pending"` et reste invisible partout tant
// qu'un admin ne l'a pas publié en console.

"use server";

import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { cleDeComptage } from "@/lib/client-ip-core";
import { LIMITE_DEPOT_PAR_IP } from "@/lib/reviews/config";
import { verifyTurnstile } from "@/lib/turnstile";
import { encryptPii } from "@/lib/pii-crypto";
import { hashIp } from "@/lib/security/ip-hash";
import { parseLocale } from "@/lib/schemas/locale";
import { signalerHoneypot } from "@/lib/security/honeypot-observable";
import { reviewSubmissionSchema } from "@/lib/schemas/review-submission-schema";
import { creerAvisClient, PHOTO_MAX_BYTES } from "./creer-avis";

export type ReviewSubmissionState =
  | { ok: true; reviewId: string; lienGoogle?: string | null; photoEcartee?: boolean }
  | { ok: false; error: string };

/** Hash IP tolérant : ne bloque JAMAIS la soumission si IP_HASH_SALT manque. */
function safeHashIp(ip: string): string | null {
  try {
    return hashIp(ip);
  } catch {
    return null;
  }
}

/** Les champs du formulaire, lus tels quels (le schéma Zod fait le tri). */
function champs(formData: FormData) {
  const lire = (nom: string) => formData.get(nom);
  return {
    firstName: lire("firstName"),
    lastName: lire("lastName"),
    email: lire("email"),
    companyName: lire("companyName"),
    entrepriseAffichee: lire("entrepriseAffichee"),
    clientSector: lire("clientSector"),
    city: lire("city"),
    authorRole: lire("authorRole"),
    companySize: lire("companySize"),
    offre: lire("offre"),
    experienceMois: lire("experienceMois"),
    experienceAnnee: lire("experienceAnnee"),
    rating: lire("rating"),
    title: lire("title"),
    comment: lire("comment"),
    photoKind: lire("photoKind"),
  };
}

export async function submitReviewAction(
  _prev: ReviewSubmissionState,
  formData: FormData,
): Promise<ReviewSubmissionState> {
  const ip = await getClientIp();

  // 1. Débit (M17) : 10 avis / heure / IP
  const rl = await checkRateLimit(`review-submit:${ip}`, LIMITE_DEPOT_PAR_IP);
  if (!rl.allowed) return { ok: false, error: "Trop de tentatives. Réessayez plus tard." };

  // 2. Leurre (robot → succès silencieux)
  const leurre = formData.get("website");
  if (leurre) {
    await signalerHoneypot("avis", leurre);
    return { ok: true, reviewId: "" };
  }

  // 3. Turnstile, souple : une vraie personne n'est jamais bloquée. Sans vérification, l'avis est
  // enregistré « en attente » et marqué, sous une limite propre, sans e-mail vers l'adresse saisie.
  const turnstileToken = formData.get("cf-turnstile-response") as string | null;
  const verifie = await verifyTurnstile(turnstileToken, ip).catch(() => false);

  // 4. Consentement obligatoire
  const consent = formData.get("consent") === "true" || formData.get("consent") === "on";
  if (!consent) return { ok: false, error: "Merci de cocher la case de consentement." };

  // 5. Validation
  const parsed = reviewSubmissionSchema.safeParse(champs(formData));
  if (!parsed.success) {
    return {
      ok: false,
      error: "Certains champs sont à corriger. Votre avis doit faire au moins 60 caractères.",
    };
  }
  const { email, ...d } = parsed.data;

  // 6. Photo facultative
  const photo = formData.get("photo");
  if (photo instanceof File && photo.size > PHOTO_MAX_BYTES) {
    return { ok: false, error: "La photo est trop lourde (5 Mo au plus)." };
  }

  let photoGardee = photo instanceof File && photo.size > 0 ? photo : null;
  let photoEcartee = false;
  if (!verifie) {
    const envois = await checkRateLimit(`review-submit:non-verifie:${cleDeComptage(ip)}`, {
      limit: 5,
      windowSec: 3600,
    });
    if (!envois.allowed) {
      return {
        ok: false,
        error:
          "Plusieurs avis viennent d'être envoyés depuis cette connexion. Réessayez plus tard, ou écrivez à contact@axion-ia.com.",
      };
    }
    // Les fichiers s'écrivent sur le disque : gardés pour les premiers envois seulement.
    if (
      photoGardee &&
      (envois.count > 3 ||
        !(
          await checkRateLimit("review-submit:photos-non-verifiees", {
            limit: 30,
            windowSec: 3600,
          })
        ).allowed)
    ) {
      photoGardee = null;
      photoEcartee = true;
    }
  }

  const r = await creerAvisClient({
    d,
    email,
    emailChiffre: encryptPii(email),
    locale: parseLocale(formData.get("locale") ?? "fr"),
    ipHash: safeHashIp(ip),
    photo: photoGardee,
    nonVerifie: !verifie,
    photoEcartee,
  });
  if (!r.ok) return { ok: false, error: r.error };
  return {
    ok: true,
    reviewId: r.reviewId,
    lienGoogle: r.lienGoogle,
    ...(photoEcartee ? { photoEcartee } : {}),
  };
}
