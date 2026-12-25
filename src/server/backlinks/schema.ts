/**
 * Contrat v1 de la copie allégée de la console backlinks (outil local).
 *
 * Strict à tous les niveaux : un champ inconnu fait refuser toute la copie, pour qu'aucune
 * donnée non prévue (photo, remarque, moyen de connexion) n'entre dans la base du site.
 */

import { z } from "zod";

const TEXTE_MAX = 500;
const ADRESSE_MAX = 2_000;
const PARAMETRES_INTERDITS = new Set(["token", "password", "secret", "otp", "magic"]);

function adresseSure(valeur: string, protocoles: RegExp): boolean {
  if (!protocoles.test(valeur)) return false;
  let url: URL;
  try {
    url = new URL(valeur);
  } catch {
    return false;
  }
  if (url.username || url.password) return false;
  return ![...url.searchParams.keys()].some((k) => PARAMETRES_INTERDITS.has(k.toLowerCase()));
}

const texte = z.string().max(TEXTE_MAX);
const texteOuNul = texte.nullable();
const adresse = z
  .string()
  .max(ADRESSE_MAX)
  .refine((v) => adresseSure(v, /^https?:\/\//i), "adresse refusée")
  .nullable();
const adresseImage = z
  .string()
  .max(ADRESSE_MAX)
  .refine((v) => adresseSure(v, /^https:\/\//i), "adresse refusée")
  .nullable();
const compteur = z.number().int().nonnegative();

const contenu = z
  .object({
    titre: texte,
    type: texteOuNul,
    etat: texte,
    date: texteOuNul,
    datePrevue: texteOuNul,
    url: adresse,
    image: adresseImage,
    axe: texteOuNul,
    cite: z.boolean(),
  })
  .strict();

const site = z
  .object({
    cle: texte,
    nom: texte,
    url: adresse,
    compte: adresse,
    famille: texteOuNul,
    statut: texte,
    rang: z.union([z.number().finite(), z.literal("ecarte")]).nullable(),
    suivi: texteOuNul,
    axes: z.array(texte),
    typeLien: texteOuNul,
    limites: texteOuNul,
    dernier: texteOuNul,
    prochain: texteOuNul,
    nb: z
      .object({
        publies: compteur,
        programmes: compteur,
        brouillons: compteur,
        attente: compteur,
        aFaire: compteur,
        aProuver: compteur,
      })
      .strict(),
    alertes: z.array(
      z.object({ niveau: z.union([z.literal(1), z.literal(2), z.literal(3)]), texte }).strict(),
    ),
    contenus: z.array(contenu).max(500),
  })
  .strict();

const article = z
  .object({
    numero: z.union([z.number().finite(), texte]),
    titre: texte,
    axe: texteOuNul,
    etat: texte,
  })
  .strict();

export const vueBacklinksSchema = z
  .object({
    version: z.literal(1),
    genereLe: z.string().max(TEXTE_MAX).datetime({ offset: true }),
    sites: z.array(site).max(2_000),
    articles: z.array(article),
  })
  .strict();

export type VueBacklinks = z.infer<typeof vueBacklinksSchema>;
export type SiteBacklinks = VueBacklinks["sites"][number];
export type ContenuBacklinks = SiteBacklinks["contenus"][number];
export type ArticleBacklinks = VueBacklinks["articles"][number];
