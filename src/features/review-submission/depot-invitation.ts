// Dépôt d'un avis client par LIEN À JETON (L4). Fonction serveur, appelée par l'action de la
// page `/avis/donner/<id>/<jeton>` ; ce fichier n'est pas un point d'entrée ("use server" est
// dans `actions-invitation.ts`).
//
// Ce que le jeton change par rapport au dépôt spontané :
//   - pas de Turnstile : le jeton authentifie la personne ;
//   - e-mail repris de l'invitation (jamais redemandé) ;
//   - avis `origine = invitation`, `isVerified = true` ;
//   - `utilisee_at` posé dans la MÊME transaction que la création → un seul avis par jeton ;
//   - revérification à la soumission (M21) : un devis refusé ou expiré ne donne pas un avis vérifié.

import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit";
import { LIMITE_DEPOT_PAR_IP, LIMITE_DEPOT_PAR_JETON } from "@/lib/reviews/config";
import { decryptPii } from "@/lib/pii-crypto";
import { hashIp } from "@/lib/security/ip-hash";
import { parseLocale } from "@/lib/schemas/locale";
import { prisma } from "@/lib/prisma";
import { lireLeurre } from "@/lib/security/nom-du-leurre";
import { MESSAGE_NON_GARDE, retenirEnvoiPiege } from "@/server/securite/envois-pieges";
import { reviewInvitationSchema } from "@/lib/schemas/review-submission-schema";
import { lireInvitation, type EtatInvitation } from "@/server/reviews/invitation-lecture";
import { creerAvisClient, PHOTO_MAX_BYTES } from "./creer-avis";

export type CodeRefus =
  EtatInvitation | "champs" | "consentement" | "photo" | "trop-de-tentatives" | "erreur";

export type ResultatDepotInvitation =
  { ok: true; reviewId: string } | { ok: false; code: CodeRefus; message: string };

const refus = (code: CodeRefus, message: string): ResultatDepotInvitation => ({
  ok: false,
  code,
  message,
});

function safeHashIp(ip: string): string | null {
  try {
    return hashIp(ip);
  } catch {
    return null;
  }
}

/** Un devis refusé ou expiré n'ouvre plus droit à un avis « vérifié ». */
async function prestationToujoursValable(
  entiteType: string | null,
  entiteId: string | null,
): Promise<boolean> {
  if (entiteType !== "devis" || !entiteId) return true;
  const devis = await prisma.devis.findUnique({
    where: { id: entiteId },
    select: { statut: true },
  });
  return !devis || (devis.statut !== "refuse" && devis.statut !== "expire");
}

export async function deposerAvisInvitation(formData: FormData): Promise<ResultatDepotInvitation> {
  const id = String(formData.get("invitationId") ?? "");
  const jeton = String(formData.get("jeton") ?? "");

  // 1. Le lien est-il bon ? (signature, public, utilisé, révoqué, expiré) — avant tout le reste.
  const lecture = await lireInvitation(id, jeton, "client");
  if (!lecture.ok) return refus(lecture.etat, "Ce lien n'est plus utilisable.");
  const inv = lecture.invitation;

  // 2. Leurre : robot → succès silencieux, rien n'est consommé.
  const leurre = lireLeurre(formData);
  if (leurre) {
    // Gardé et marqué « à vérifier », jamais jeté.
    const retenu = await retenirEnvoiPiege("avis", leurre, formData);
    if (!retenu) return refus("erreur", MESSAGE_NON_GARDE);
    if (retenu.fichiersNonGardes)
      return refus("photo", "La photo n'a pas pu être enregistrée. Envoyez l'avis sans elle.");
    return { ok: true, reviewId: "" };
  }

  // 3. Débit : 5 envois / h par jeton, 10 / h par IP (M17).
  const ip = await getClientIp();
  const [parJeton, parIp] = await Promise.all([
    checkRateLimit(`review-invit:${inv.id}`, LIMITE_DEPOT_PAR_JETON),
    checkRateLimit(`review-invit-ip:${ip}`, LIMITE_DEPOT_PAR_IP),
  ]);
  if (!parJeton.allowed || !parIp.allowed) {
    return refus("trop-de-tentatives", "Trop de tentatives. Réessayez dans une heure.");
  }

  // 4. Consentement obligatoire, puis validation.
  const consent = formData.get("consent") === "on" || formData.get("consent") === "true";
  if (!consent) return refus("consentement", "Merci de cocher la case de consentement.");
  const parsed = reviewInvitationSchema.safeParse({
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    companyName: formData.get("companyName"),
    entrepriseAffichee: formData.get("entrepriseAffichee"),
    clientSector: formData.get("clientSector"),
    city: formData.get("city"),
    authorRole: formData.get("authorRole"),
    companySize: formData.get("companySize"),
    offre: formData.get("offre"),
    experienceMois: formData.get("experienceMois"),
    experienceAnnee: formData.get("experienceAnnee"),
    rating: formData.get("rating"),
    title: formData.get("title"),
    comment: formData.get("comment"),
    photoKind: formData.get("photoKind"),
  });
  if (!parsed.success) {
    return refus(
      "champs",
      "Certains champs sont à corriger. Votre avis doit faire au moins 60 caractères.",
    );
  }

  const photo = formData.get("photo");
  if (photo instanceof File && photo.size > PHOTO_MAX_BYTES) {
    return refus("photo", "La photo est trop lourde (5 Mo au plus).");
  }

  // 5. M21 : la prestation est-elle toujours valable ?
  if (!(await prestationToujoursValable(inv.entiteType, inv.entiteId))) {
    return refus("revoquee", "Cette demande d'avis n'est plus d'actualité.");
  }

  // 6. Écriture (transaction : invitation consommée + avis créé).
  const email = decryptPii(inv.emailEnc);
  const r = await creerAvisClient({
    d: parsed.data,
    email,
    emailChiffre: inv.emailEnc,
    locale: parseLocale(formData.get("locale") ?? "fr"),
    ipHash: safeHashIp(ip),
    photo: photo instanceof File ? photo : null,
    invitation: { id: inv.id },
  });
  if (!r.ok) {
    return r.code === "utilisee"
      ? refus("utilisee", r.error)
      : refus(r.code === "photo" ? "photo" : "erreur", r.error);
  }
  return { ok: true, reviewId: r.reviewId };
}
