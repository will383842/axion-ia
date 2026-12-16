/**
 * F2 (lot L4) : validation (Zod) d'un type de collaborateur saisi dans la console « Types ». Pur.
 *
 * Les textes publics d'un hub (libellé public, titre, phrase, Q/R) passent la garde lexicale du chantier :
 * jamais « réseau », « apporteur », « indépendant », « freelance », « gratuit », « Aucun gain garanti »,
 * aucun prix (€), aucune ville nommée par défaut (« Grenoble »), « Axion-IA.com » sans « .com » est corrigé automatiquement en « Axion-IA.com » (jamais refusé).
 */
import { z } from "zod";

import { normaliserMarque } from "../normaliser-marque";
import { FAQ_HUB_MAX, FORMES_TYPE, JETONS_TYPE } from "../types-collaborateur";
import { SLUG_CATEGORIE } from "./schemas";

/** Adresse d'un hub : `/fr/equipe/<hubSlug>` (minuscules, chiffres, tirets). */
export const SLUG_HUB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const INTERDITS: ReadonlyArray<[RegExp, string]> = [
  [/r[ée]seau/i, "« réseau »"],
  [/apporteu/i, "« apporteur »"],
  [/ind[ée]pendan/i, "« indépendant »"],
  [/freelance/i, "« freelance »"],
  [/gratuit/i, "« gratuit »"],
  [/aucun gain garanti/i, "« Aucun gain garanti »"],
  [/€|\beuros?\b|\d+\s?%/i, "un prix ou un pourcentage"],
  [/grenoble/i, "« Grenoble »"],
];

/** Premier motif interdit trouvé dans un texte public, ou `null`. */
export function motInterditPublic(texte: string): string | null {
  for (const [re, libelle] of INTERDITS) if (re.test(texte)) return libelle;
  return null;
}

const SANS_HTML = /^[^<>]*$/;

const textePublic = (min: number, max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform(normaliserMarque)
    .pipe(
      z
        .string()
        .min(min)
        .regex(SANS_HTML, "Pas de HTML")
        .superRefine((v, ctx) => {
          const m = motInterditPublic(v);
          if (m) ctx.addIssue({ code: "custom", message: `Texte public : ${m} est interdit.` });
        }),
    );

export const champsTypeSchema = z
  .object({
    hubSlug: z.string().trim().min(2).max(60).regex(SLUG_HUB, "Minuscules, chiffres et tirets"),
    libelleInterne: z.string().trim().min(1).max(80).regex(SANS_HTML, "Pas de HTML"),
    libellePublic: textePublic(1, 80),
    titreHub: textePublic(1, 160),
    phraseHub: z.union([z.literal(""), textePublic(1, 240)]),
    faq: z
      .array(z.object({ question: textePublic(1, 200), reponse: textePublic(1, 600) }).strict())
      .max(FAQ_HUB_MAX),
    jetonCouleur: z.enum(JETONS_TYPE),
    forme: z.enum(FORMES_TYPE),
    ordre: z.coerce.number().int().min(0).max(10000),
    actif: z.boolean(),
  })
  .strict();

export const creationTypeSchema = champsTypeSchema.extend({
  slug: z.string().trim().regex(SLUG_CATEGORIE, "Minuscules, chiffres et tirets bas (2 à 40)"),
});

export type ChampsType = z.infer<typeof champsTypeSchema>;
export type CreationType = z.infer<typeof creationTypeSchema>;

/** FormData de la console → objet à valider (Q/R : paires `faq_q_<i>` / `faq_r_<i>`, vides ignorées). */
export function typeDepuisFormData(fd: FormData): Record<string, unknown> {
  const t = (k: string) => {
    const v = fd.get(k);
    return typeof v === "string" ? v : "";
  };
  const faq: Array<{ question: string; reponse: string }> = [];
  for (let i = 0; i < FAQ_HUB_MAX; i++) {
    const question = t(`faq_q_${i}`).trim();
    const reponse = t(`faq_r_${i}`).trim();
    if (question !== "" || reponse !== "") faq.push({ question, reponse });
  }
  const objet: Record<string, unknown> = {
    hubSlug: t("hubSlug").toLowerCase(),
    libelleInterne: t("libelleInterne"),
    libellePublic: t("libellePublic"),
    titreHub: t("titreHub"),
    phraseHub: t("phraseHub").trim(),
    faq,
    jetonCouleur: t("jetonCouleur"),
    forme: t("forme"),
    ordre: t("ordre") === "" ? 100 : t("ordre"),
    actif: fd.get("actif") === "on",
  };
  if (fd.has("slug")) objet["slug"] = t("slug").toLowerCase();
  return objet;
}
