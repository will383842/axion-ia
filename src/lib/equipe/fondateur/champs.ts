// Contenus « à fournir de Williams » de la page fondateur (lot L2, PLAN-F1-F2-F3 §1 et §6).
//
// Source unique (SiteSetting `equipe.fondateur.contenu`, JSON) : AUCUNE migration. Tout champ est
// vide par défaut ; un bloc vide n'est PAS affiché et n'entre pas au JSON-LD. Rien n'est inventé
// ici : aucune valeur par défaut autre que « vide ».
//
// Module pur, sans `server-only` : le lecteur est tolérant (valeur illisible ou base stub →
// contenu vide, jamais d'exception).
import { z } from "zod";

import { normaliserMarque } from "../normaliser-marque";

export const CLE_CONTENU_FONDATEUR = "equipe.fondateur.contenu";
export const NB_REFUS_MAX = 3;

/** Garde lexicale (charte) : refus à l'écriture, pas seulement en relecture. */
const INTERDITS: ReadonlyArray<[RegExp, string]> = [
  [/r[ée]seau/i, "le mot « réseau »"],
  [/aucun gain garanti/i, "la formule « Aucun gain garanti »"],
  [/gratuit/i, "le mot « gratuit »"],
  [/\d\s?(€|euros?)/i, "un prix chiffré"],
  [/grenoble/i, "« Grenoble » (réservé aux mentions de siège)"],
  [/[<>]/, "du HTML brut (« < » ou « > »)"],
];

const texte = (max: number) =>
  z
    .string()
    .trim()
    .transform(normaliserMarque)
    .pipe(
      z
        .string()
        .min(1)
        .max(max)
        .superRefine((s, ctx) => {
          for (const [re, nom] of INTERDITS) {
            if (re.test(s)) ctx.addIssue({ code: "custom", message: `Texte refusé : ${nom}.` });
          }
        }),
    );

const jour = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date au format AAAA-MM-JJ.")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "Cette date n'existe pas.");
const urlHttps = z
  .string()
  .trim()
  .max(300)
  .url()
  .refine((u) => u.startsWith("https://"), "Adresse en https:// uniquement.");

const entierPositif = z.number().int().min(1).max(1_000_000);

export const SchemaParcours = z
  .object({
    periode: texte(40),
    fonction: texte(160),
    effectifMax: entierPositif.optional(),
    international: z.boolean().optional(),
  })
  .strict();

export const SchemaCitation = z
  .object({ texte: texte(500), date: jour, contexte: texte(200) })
  .strict();

/** Un cas n'existe pas sans l'accord écrit du client : la date est obligatoire. */
export const SchemaCas = z
  .object({
    titre: texte(160),
    avant: texte(500),
    apres: texte(500),
    dateAccordClient: jour,
  })
  .strict();

export const SchemaMedia = z.object({ titre: texte(160), url: urlHttps }).strict();
export const SchemaCertification = z.object({ nom: texte(160), statut: texte(80) }).strict();

/** Fichier de `public/images/`, sans dossier ni extension. */
export const FORME_PHOTO_FONDATEUR = /^axion-ia-williams-jullin-[a-z0-9]+(-[a-z0-9]+)*$/;
export const SchemaPhotoHeros = z
  .object({ fichier: z.string().regex(FORME_PHOTO_FONDATEUR), alt: texte(200) })
  .strict();

export const SchemaEffectifs = z
  .object({
    membres: entierPositif.optional(),
    roles: entierPositif.optional(),
    regions: entierPositif.optional(),
  })
  .strict();

export const SchemaContenuFondateur = z
  .object({
    parcours: z.array(SchemaParcours).max(20).default([]),
    declic: texte(800).optional(),
    citations: z.array(SchemaCitation).max(20).default([]),
    refus: z.array(texte(240)).max(NB_REFUS_MAX).default([]),
    cas: z.array(SchemaCas).max(10).default([]),
    medias: z.array(SchemaMedia).max(20).default([]),
    certifications: z.array(SchemaCertification).max(20).default([]),
    sameAsPlus: z.array(urlHttps).max(10).default([]),
    photoHeros: SchemaPhotoHeros.optional(),
    effectifs: SchemaEffectifs.optional(),
  })
  .strict();

export type ContenuFondateur = z.infer<typeof SchemaContenuFondateur>;

export function contenuFondateurVide(): ContenuFondateur {
  return SchemaContenuFondateur.parse({});
}

/** Vrai si aucun bloc n'est renseigné (la page n'affiche alors aucun bloc « à fournir »). */
export function contenuFondateurEstVide(c: ContenuFondateur): boolean {
  return (
    c.parcours.length === 0 &&
    !c.declic &&
    c.citations.length === 0 &&
    c.refus.length === 0 &&
    c.cas.length === 0 &&
    c.medias.length === 0 &&
    c.certifications.length === 0 &&
    c.sameAsPlus.length === 0 &&
    !c.photoHeros &&
    !c.effectifs
  );
}

/**
 * Lecteur tolérant : une valeur illisible ne fait jamais tomber la page. Chaque bloc est validé
 * séparément ; un bloc invalide devient vide, les autres sont gardés.
 */
export function lireContenuFondateur(valeur: unknown): ContenuFondateur {
  if (valeur === null || typeof valeur !== "object" || Array.isArray(valeur)) {
    return contenuFondateurVide();
  }
  const brut = valeur as Record<string, unknown>;
  const sortie: Record<string, unknown> = {};
  for (const [cle, schema] of Object.entries(SchemaContenuFondateur.shape)) {
    if (!(cle in brut)) continue;
    const r = (schema as z.ZodTypeAny).safeParse(brut[cle]);
    if (r.success && r.data !== undefined) sortie[cle] = r.data;
  }
  return SchemaContenuFondateur.parse(sortie);
}
