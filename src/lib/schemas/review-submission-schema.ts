// Schéma de validation du formulaire public de dépôt d'avis (/avis/deposer).
//
// Règles clés :
// - `comment` min 60 caractères (L4, chantier « Avis » ; 120 avant) : court mais assez pour que
//   la fiche `/avis/[slug]` ne soit pas vide. Trois questions d'aide guident l'auteur.
// - `lastName` sert UNIQUEMENT à dériver l'initiale publique ; le nom complet
//   n'est jamais persisté (minimisation RGPD).
// - `rating` coercé entier 1..5 (contrainte DB CHECK en défense supplémentaire).

import { z } from "zod";
import { REVIEW_COMMENT_MIN, REVIEW_COMMENT_MAX } from "@/lib/forms/review-submission-limites";
import { isOffre } from "@/lib/reviews/offres";
import { TAILLES_ENTREPRISE } from "@/lib/reviews/config";

export { REVIEW_COMMENT_MIN, REVIEW_COMMENT_MAX } from "@/lib/forms/review-submission-limites";

const optStr = (max: number) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : v), z.string().max(max).optional());

/** Case à cocher HTML : absente = faux ; « on » / « true » = vrai. */
const caseCochee = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

const champsCommuns = {
  firstName: z.string().trim().min(1).max(80),
  /** Nom complet — utilisé seulement pour dériver l'initiale, jamais persisté. */
  lastName: z.string().trim().min(1).max(80),
  companyName: optStr(200),
  /** Le nom de l'entreprise n'est publié qu'avec l'accord de l'auteur (défaut : non). */
  entrepriseAffichee: caseCochee.default(false),
  /** Secteur client — slug ClientSectorSlug ou libellé libre (normalisé côté serveur). */
  clientSector: optStr(80),
  city: optStr(120),
  /** Fonction (métier) de l'auteur — facultatif, affiché avec son accord. */
  authorRole: optStr(80),
  /** Taille de l'entreprise — facultatif, liste fermée. */
  companySize: z.preprocess(
    (v) => (v === "" || v == null ? undefined : v),
    z.enum(TAILLES_ENTREPRISE).optional(),
  ),
  /** Prestation notée (les 7 offres) — obligatoire. */
  offre: z.string().refine((v) => isOffre(v), { message: "prestation inconnue" }),
  /** Mois et année de la prestation (D111-17) — obligatoires, jamais dans le futur. */
  experienceMois: z.coerce.number().int().min(1).max(12),
  experienceAnnee: z.coerce.number().int().min(2020).max(2100),
  rating: z.coerce.number().int().min(1).max(5),
  title: optStr(160),
  comment: z.string().trim().min(REVIEW_COMMENT_MIN).max(REVIEW_COMMENT_MAX),
  /** "portrait" (par défaut) ou "logo" — décrit la photo optionnelle. */
  photoKind: z.preprocess(
    (v) => (v === "logo" ? "logo" : "portrait"),
    z.enum(["portrait", "logo"]),
  ),
};

/** Le mois de l'expérience ne peut pas être postérieur au mois en cours. */
function pasDansLeFutur(d: { experienceMois: number; experienceAnnee: number }): boolean {
  const maintenant = new Date();
  const clef = d.experienceAnnee * 12 + d.experienceMois;
  return clef <= maintenant.getUTCFullYear() * 12 + maintenant.getUTCMonth() + 1;
}
const MSG_FUTUR = {
  message: "la prestation ne peut pas être dans le futur",
  path: ["experienceMois"],
};

/** Dépôt spontané : l'e-mail est demandé (jamais publié). */
export const reviewSubmissionSchema = z
  .object({
    ...champsCommuns,
    /** Email — jamais public ; chiffré au repos (vérification + accusé + contact RGPD). */
    email: z.string().trim().email().max(180),
  })
  .refine(pasDansLeFutur, MSG_FUTUR);

/** Arrivée par lien à jeton : l'e-mail est celui de l'invitation, il n'est pas redemandé. */
export const reviewInvitationSchema = z.object(champsCommuns).refine(pasDansLeFutur, MSG_FUTUR);

/** 1er du mois, en UTC : c'est ce que stocke `customer_reviews.date_experience`. */
export function premierDuMois(annee: number, mois: number): Date {
  return new Date(Date.UTC(annee, mois - 1, 1));
}

export type ReviewSubmissionInput = z.infer<typeof reviewSubmissionSchema>;
export type ReviewInvitationInput = z.infer<typeof reviewInvitationSchema>;

/** Dérive l'initiale publique du nom de famille (ex. "Dupont" → "D."). */
export function deriveLastInitial(lastName: string): string {
  const first = lastName.trim().charAt(0).toUpperCase();
  return first ? `${first}.` : "";
}
