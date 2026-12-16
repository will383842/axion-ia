/**
 * État des posts reçu du Studio (G6). Module PUR : forme du corps, forme des liens, règle
 * « un état ne recule jamais ». Aucune lecture, aucune écriture, aucun texte de post.
 */
import { z } from "zod";

export const RESEAUX_POSTS = ["linkedin", "instagram", "facebook"] as const;
export const ETATS_POSTS = [
  "a_valider",
  "programme",
  "publie",
  "retire_studio",
  "archive",
  "echec",
] as const;

export type ReseauPost = (typeof RESEAUX_POSTS)[number];
export type EtatPost = (typeof ETATS_POSTS)[number];

export const MAX_POSTS_PAR_ENVOI = 100;
export const LIEN_PUBLIC_MAX = 500;

const DOMAINES_LIEN = ["linkedin.com", "instagram.com", "facebook.com"] as const;

/** `https://` sur linkedin.com, instagram.com ou facebook.com (et leurs sous-domaines) seulement. */
export function lienPublicAdmis(valeur: string): boolean {
  if (valeur.length > LIEN_PUBLIC_MAX) return false;
  let url: URL;
  try {
    url = new URL(valeur);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
  const h = url.hostname.toLowerCase();
  return DOMAINES_LIEN.some((d) => h === d || h.endsWith(`.${d}`));
}

const dateIso = z.string().datetime({ offset: true });

const postSchema = z
  .object({
    cle: z.string().regex(/^[0-9a-f]{16}$/),
    reseau: z.enum(RESEAUX_POSTS),
    cleStudio: z
      .string()
      .min(1)
      .max(80)
      .regex(/^[A-Za-z0-9_.:-]+$/),
    etat: z.enum(ETATS_POSTS),
    prevuLe: dateIso.optional(),
    publieLe: dateIso.optional(),
    lienPublic: z.string().refine(lienPublicAdmis).optional(),
  })
  .strict();

export const corpsEtatPostsSchema = z
  .object({
    schemaVersion: z.literal(1),
    posts: z.array(postSchema).max(MAX_POSTS_PAR_ENVOI),
  })
  .strict();

export type PostRecu = z.infer<typeof postSchema>;

/** Ordre des états qui avancent. `archive` et `echec` n'y figurent pas (voir `transitionAdmise`). */
const RANG: Partial<Record<EtatPost, number>> = {
  a_valider: 0,
  programme: 1,
  publie: 2,
  retire_studio: 3,
};

/**
 * Un état ne recule jamais. Entre deux états du même ordre : même état = rejeu (admis, met à jour
 * les dates), état plus avancé = admis, plus ancien = refusé. `archive` et `echec` ne sont admis
 * que depuis `a_valider` ou `programme` ; une fois posés, seul le même état est admis (rejeu).
 */
export function transitionAdmise(actuel: EtatPost | null, recu: EtatPost): boolean {
  if (actuel === null) return true;
  if (actuel === recu) return true;
  if (recu === "archive" || recu === "echec") {
    return actuel === "a_valider" || actuel === "programme";
  }
  const rangActuel = RANG[actuel];
  const rangRecu = RANG[recu];
  if (rangActuel === undefined || rangRecu === undefined) return false;
  return rangRecu > rangActuel;
}
