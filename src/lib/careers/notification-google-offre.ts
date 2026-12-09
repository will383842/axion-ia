// Quelle notification envoyer à l'API d'indexation de Google pour une offre ?
//
// - `publish` : l'offre vient d'être publiée ou republiée (page en 200).
// - `filled`  : l'offre est marquée pourvue. La page reste en 200 (en noindex).
// - `delete`  : l'offre est archivée ou supprimée. La page répond 404.
//
// Règle : `URL_DELETED` n'est réservé qu'aux pages qui disparaissent (404/410 ou
// redirigées). Une page encore en 200 reçoit `URL_UPDATED` : Google la relit.
// Décision du 09/12 : un vivier publié porte un JobPosting comme toute offre ; il suit donc
// la règle commune (notification seulement si la page est réellement indexable).
import type { JobOffer } from "../../../prisma/generated/client";
import { isJobOfferIndexable } from "@/lib/careers/job-offers";
import { estOffreVivier } from "@/lib/careers/offre-ouverte";

export type EvenementOffre = "publish" | "filled" | "delete";
export type NotificationGoogle = "update" | "delete" | null;

export function typeNotificationGoogle(
  slug: string,
  event: EvenementOffre,
  offer?: Pick<JobOffer, "status" | "filledAt" | "indexationTier" | "validThrough">,
): NotificationGoogle {
  if (event === "delete") return "delete";
  if (event === "filled") return estOffreVivier(slug) ? "update" : "delete";
  // Offre ouverte publiée : seulement si la page est réellement indexable.
  if (offer && !isJobOfferIndexable(offer)) return null;
  return "update";
}
