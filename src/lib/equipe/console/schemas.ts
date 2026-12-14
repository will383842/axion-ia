/**
 * Validation (Zod) des fiches collaborateurs saisies dans la console. Pur : aucun accès base.
 *
 * Le serveur ne fait jamais confiance au navigateur pour le lieu : seul un `citySlug` ou un
 * `departmentCode` est accepté, les coordonnées sont recalculées côté serveur.
 */
import { z } from "zod";

import { estSlugReserve } from "../donnees";
import {
  MESSAGE_INTITULE_INTERDIT,
  intituleAdmis,
  intituleApporteurAdmis,
} from "../garde-independance";

/**
 * F2 : catégorie OUVERTE (types créés en console). Ici la FORME seulement ; l'appartenance (liste figée ∪
 * types actifs en base) est vérifiée par l'action (`categorieEquipeValide`).
 */
export const SLUG_CATEGORIE = /^[a-z][a-z0-9_]{1,39}$/;

export const SLUG_COLLABORATEUR = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Note de preuve exigée quand un accord est saisi depuis la console (vérifiée dans l'action). */
export const NOTE_PREUVE_MIN = 10;

const texteCourt = (max: number) => z.string().trim().max(max);
const optionnel = (max: number) =>
  texteCourt(max)
    .optional()
    .transform((v) => (v === undefined || v === "" ? null : v));

const CARACTERES_INTERDITS =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/;

/** Ni `<` ni `>`, ni caractère de contrôle ou de sens du texte, ni image ou lien Markdown non https. */
const sansHtml = (v: string) =>
  !/[<>]/.test(v) &&
  !CARACTERES_INTERDITS.test(v) &&
  !/!\[/.test(v) &&
  !/\]\(\s*(?!https:\/\/)/i.test(v);

/** Un seul mot (trait d'union et apostrophe permis) : le nom de famille ne passe pas. */
const PRENOM = /^[\p{L}][\p{L}\p{M}'’-]*$/u;

/** Adresse https sans identifiants ni port ; stockée sous sa forme normalisée. */
const urlHttps = (max: number, linkedin = false) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v, ctx) => {
      if (v === undefined || v === "") return null;
      try {
        const u = new URL(v);
        const ok =
          u.protocol === "https:" &&
          u.username === "" &&
          u.password === "" &&
          u.port === "" &&
          (!linkedin ||
            (/^((www|[a-z]{2})\.)?linkedin\.com$/.test(u.hostname) &&
              u.search === "" &&
              u.hash === "" &&
              /^\/(in|company)\/[A-Za-z0-9_%-]+\/?$/.test(u.pathname)));
        if (ok && u.href.length <= max) return u.href;
      } catch {
        /* refusée ci-dessous */
      }
      ctx.addIssue({
        code: "custom",
        message: linkedin ? "Adresse LinkedIn https valide requise" : "Adresse https attendue",
      });
      return z.NEVER;
    });

const liste = (maxItems: number, maxLen: number) =>
  z
    .array(z.string().trim().min(1).max(maxLen).refine(sansHtml, "Pas de HTML"))
    .max(maxItems)
    .default([]);

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(SLUG_COLLABORATEUR, "Minuscules, chiffres et tirets seulement")
  .refine((s) => !estSlugReserve(s), "Ce slug est réservé");

const ficheBaseSchema = z
  .object({
    category: z.string().trim().regex(SLUG_CATEGORIE, "Catégorie invalide"),
    firstName: z.string().trim().min(1).max(80).regex(PRENOM, "Prénom seul : un mot, sans chiffre"),
    organizationName: optionnel(160),
    jobTitle: z.string().trim().min(1).max(120).refine(sansHtml, "Pas de HTML"),
    headline: optionnel(200),
    bioMd: optionnel(2000),
    skills: liste(20, 60),
    languages: liste(10, 40),
    websiteUrl: urlHttps(512),
    linkedinUrl: urlHttps(512, true),
    /** Un lieu : une ville OU un département, jamais les deux, jamais d'adresse. */
    citySlug: optionnel(100),
    departmentCode: optionnel(3),
    showOnMap: z.boolean().default(false),
    /** Vide à la création : le serveur le propose. */
    slug: slugSchema.optional(),
    sortOrder: z.number().int().min(0).max(10000).default(100),
    consentPublication: z.boolean().default(false),
    consentLinkedin: z.boolean().default(false),
    consentNote: optionnel(2000),
  })
  .strict();

export const champsFicheSchema = ficheBaseSchema.superRefine((v, ctx) => {
  for (const cle of ["headline", "bioMd", "organizationName"] as const) {
    const val = v[cle];
    if (val !== null && !sansHtml(val)) {
      ctx.addIssue({ code: "custom", path: [cle], message: "Pas de HTML" });
    }
  }
  const admis = v.category === "apporteur" ? intituleApporteurAdmis : intituleAdmis;
  if (!admis(v.jobTitle)) {
    ctx.addIssue({ code: "custom", path: ["jobTitle"], message: MESSAGE_INTITULE_INTERDIT });
  }
  if (v.citySlug !== null && v.departmentCode !== null) {
    ctx.addIssue({ code: "custom", path: ["citySlug"], message: "Une ville OU un département" });
  }
  if (v.organizationName !== null && v.category !== "partenaire") {
    ctx.addIssue({
      code: "custom",
      path: ["organizationName"],
      message: "Nom de structure réservé à la catégorie partenaire",
    });
  }
});

export const identiteFicheSchema = ficheBaseSchema.pick({ category: true, firstName: true });

export type ChampsFiche = z.infer<typeof champsFicheSchema>;

export const idSchema = z.string().uuid();

/** Base d'un slug : « prénom-ville » (ou « prénom-département »), sans accents. */
export function baseSlug(parts: readonly (string | null | undefined)[]): string {
  return parts
    .filter((p): p is string => typeof p === "string" && p.trim() !== "")
    .join(" ")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

/** Candidats dans l'ordre : base, puis base-2, base-3… (jamais la catégorie, W7). */
export function candidatsSlug(base: string, max = 20): string[] {
  const racine = base === "" ? "collaborateur" : base;
  const out = [racine];
  for (let i = 2; out.length < max; i++) out.push(`${racine}-${i}`);
  return out.map((s) => s.slice(0, 120));
}
